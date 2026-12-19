import crypto from "node:crypto";
import { NotFoundError } from "../../shared/errors.js";
import { estimateDriveMinutes, googleMapsDirectionsUrl, haversineKm } from "../../shared/geo.js";
import { computeMarketSummary } from "../bidding/bid.dto.js";
import { mapBidToDto } from "../bidding/bid.mapper.js";
import { bidRepository } from "../bidding/bid.repository.js";
import { getEffectiveCoordinates, mapProviderToDto } from "../providers/provider.mapper.js";
import { providerRepository } from "../providers/provider.repository.js";
import { mapSosToDto } from "../sos/sos.mapper.js";
import { sosRepository } from "../sos/sos.repository.js";
import { buildAlertListResponse, buildTowFeedResponse } from "./dispatch.dto.js";
import { sendDispatchEmail } from "./dispatch.email.service.js";
import { mapDispatchAlertToDto } from "./dispatch.mapper.js";
import { dispatchRepository } from "./dispatch.repository.js";

const PUBLIC_TOW_PORTAL_URL =
  process.env.HWY_TOW_PORTAL_URL || "https://wls-portal.iipc.ca/HwyHelp/?mode=tow";

export const dispatchUseCase = {
  /**
   * Broadcasts real dispatch alerts (MongoDB + SMTP Email) to nearby registered Tow Companies
   * whenever a stranded motorist submits a new SOS request.
   */
  async notifyNearbyTowCompaniesOnNewSos(sosDto) {
    const allTowDocs = await providerRepository.findAll({
      type: { $in: ["TOW_TRUCK", "ROADSIDE_TECH"] },
      isAvailable: true,
    });

    const radius = Number(sosDto.searchRadiusKm || 100);
    const ranked = allTowDocs
      .map((doc) => {
        const eff = getEffectiveCoordinates(doc);
        const distanceKm = haversineKm(eff.lat, eff.lng, sosDto.pickup.lat, sosDto.pickup.lng);
        return { doc, eff, distanceKm };
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);

    const nearby = ranked.filter((x) => x.distanceKm <= radius);
    const targets = nearby.length ? nearby : ranked.slice(0, 5);

    const issuesText = (sosDto.issueTypes?.length ? sosDto.issueTypes : [sosDto.issueType])
      .map((i) => i.replaceAll("_", " "))
      .join(" + ");

    const notified = [];
    for (const { doc, distanceKm } of targets) {
      const alertCode = `ALT-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
      const title = `New Stranded Motorist SOS (${sosDto.sosCode}) — ${distanceKm} km away`;
      const message = `${sosDto.vehicle.year} ${sosDto.vehicle.color} ${sosDto.vehicle.make} ${sosDto.vehicle.model} (${sosDto.vehicle.drivetrain}) | Issues: ${issuesText} | Route: ${sosDto.towDistanceKm} km to ${sosDto.dropoff.mechanicName || sosDto.dropoff.address}.`;

      const portalLink = `${PUBLIC_TOW_PORTAL_URL}&provider=${encodeURIComponent(doc.providerCode)}&sos=${encodeURIComponent(sosDto.sosCode)}`;
      const emailRes = await sendDispatchEmail({
        to: doc.email,
        subject: `[HwyHelp SOS] ${title} — Submit Your Tow Bid`,
        text: `${title}\n${message}\nPickup: ${sosDto.pickup.address}\nDrop-off: ${sosDto.dropoff.mechanicName || sosDto.dropoff.address}\nOpen Tow Portal to bid now: ${portalLink}`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:16px;border:1px solid #dce3ee;border-radius:10px;">
            <h2 style="color:#c92a2a;margin:0 0 8px;">🚨 Live Roadside SOS Near You (${sosDto.sosCode})</h2>
            <p style="margin:0 0 12px;">Hello <b>${doc.businessName}</b>, a stranded motorist needs help <b>${distanceKm} km</b> from your location:</p>
            <ul style="line-height:1.6;">
              <li><b>Vehicle:</b> ${sosDto.vehicle.year} ${sosDto.vehicle.color} ${sosDto.vehicle.make} ${sosDto.vehicle.model} (${sosDto.vehicle.drivetrain})</li>
              <li><b>Issues:</b> ${issuesText}</li>
              <li><b>Notes:</b> ${sosDto.issueDescription || "None"}</li>
              <li><b>Pickup:</b> ${sosDto.pickup.address}</li>
              <li><b>Drop-off:</b> ${sosDto.dropoff.mechanicName || sosDto.dropoff.address} (${sosDto.towDistanceKm} km)</li>
              <li><b>Family/Weather:</b> ${sosDto.hasFamilyWithKids ? `Family + ${sosDto.kidsCount} kids` : "Standard"} • ${sosDto.weatherCondition}</li>
            </ul>
            <p style="margin-top:16px;">
              <a href="${portalLink}" style="display:inline-block;background:#1971c2;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:700;">
                Open Live Tow Bidding Portal & Submit Bid →
              </a>
            </p>
          </div>
        `,
      });

      const saved = await dispatchRepository.create({
        alertCode,
        eventType: "NEW_SOS_NEARBY",
        sosCode: sosDto.sosCode,
        providerCode: doc.providerCode,
        providerName: doc.businessName,
        recipientEmail: doc.email || "",
        distanceKm,
        title,
        message,
        emailDeliveryStatus: emailRes.status,
        emailError: emailRes.error,
      });

      notified.push({
        providerCode: doc.providerCode,
        providerName: doc.businessName,
        distanceKm,
        emailDeliveryStatus: saved.emailDeliveryStatus,
      });
    }

    return notified;
  },

  /**
   * Sends high-priority BID_WON alert (MongoDB + SMTP Email) to the chosen Tow Truck operator
   * the instant a motorist locks their bid!
   */
  async notifyWinningTowCompanyOnBidLocked(sosDto, winningBidDto) {
    const providerDoc = await providerRepository.findByCode(winningBidDto.providerCode);
    const recipientEmail = providerDoc?.email || "";
    const alertCode = `ALT-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const title = `🎉 BID WON (${sosDto.sosCode}) — Locked at $${winningBidDto.bidPrice} CAD!`;
    const message = `${sosDto.motoristName} (${sosDto.motoristPhone}) chose your bid! Pickup: ${sosDto.pickup.address} → Drop-off: ${sosDto.dropoff.mechanicName || sosDto.dropoff.address}.`;

    const pickupNav = googleMapsDirectionsUrl(
      winningBidDto.towStartLocation.lat,
      winningBidDto.towStartLocation.lng,
      sosDto.pickup.lat,
      sosDto.pickup.lng
    );
    const portalLink = `${PUBLIC_TOW_PORTAL_URL}&provider=${encodeURIComponent(winningBidDto.providerCode)}&sos=${encodeURIComponent(sosDto.sosCode)}`;

    const emailRes = await sendDispatchEmail({
      to: recipientEmail,
      subject: `[HwyHelp BID WON] Dispatch Assigned — ${sosDto.sosCode} ($${winningBidDto.bidPrice} CAD)`,
      text: `${title}\n${message}\nNavigate to motorist: ${pickupNav}\nTow Portal: ${portalLink}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:16px;border:2px solid #2b8a3e;border-radius:10px;background:#ebfbee;">
          <h2 style="color:#2b8a3e;margin:0 0 8px;">✅ YOU WON THIS BID — DISPATCH ASSIGNED!</h2>
          <p><b>${sosDto.motoristName}</b> committed and locked your bid of <b>$${winningBidDto.bidPrice} CAD</b> for <b>${sosDto.sosCode}</b>.</p>
          <ul style="line-height:1.6;">
            <li><b>Motorist Phone:</b> ${sosDto.motoristPhone}</li>
            <li><b>Vehicle:</b> ${sosDto.vehicle.year} ${sosDto.vehicle.color} ${sosDto.vehicle.make} ${sosDto.vehicle.model} (${sosDto.vehicle.licensePlate || "N/A"})</li>
            <li><b>Pickup:</b> ${sosDto.pickup.address}</li>
            <li><b>Destination:</b> ${sosDto.dropoff.mechanicName || sosDto.dropoff.address}</li>
          </ul>
          <p style="margin-top:16px;">
            <a href="${portalLink}" style="display:inline-block;background:#2b8a3e;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:700;margin-right:8px;">
              Open Tow Portal & Confirm En Route
            </a>
            <a href="${pickupNav}" style="display:inline-block;background:#1971c2;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:700;">
              Google Maps Navigation
            </a>
          </p>
        </div>
      `,
    });

      const saved = await dispatchRepository.create({
      alertCode,
      eventType: "BID_WON",
      sosCode: sosDto.sosCode,
      providerCode: winningBidDto.providerCode,
      providerName: winningBidDto.providerName,
      recipientEmail,
      distanceKm: winningBidDto.distanceToPickupKm,
      title,
      message,
      emailDeliveryStatus: emailRes.status,
      emailError: emailRes.error,
    });

    return mapDispatchAlertToDto(saved);
  },

  /**
   * Notifies a Tow Company when a motorist sends a counter-offer price to negotiate.
   */
  async notifyCounterOfferToVendor(sosDto, bidDto, proposedPrice, note = "") {
    const providerDoc = await providerRepository.findByCode(bidDto.providerCode);
    const recipientEmail = providerDoc?.email || "";
    const alertCode = `ALT-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const title = `🤝 Counter-Offer: $${proposedPrice} CAD on ${sosDto.sosCode} (Your bid: $${bidDto.bidPrice})`;
    const message = `${sosDto.motoristName} wants to negotiate! If you agree to $${proposedPrice} CAD, the deal locks immediately.${note ? ` Note: "${note}"` : ""}`;

    const saved = await dispatchRepository.create({
      alertCode,
      eventType: "COUNTER_OFFER",
      sosCode: sosDto.sosCode,
      providerCode: bidDto.providerCode,
      providerName: bidDto.providerName,
      recipientEmail,
      distanceKm: bidDto.distanceToPickupKm || 0,
      title,
      message,
      emailDeliveryStatus: "QUEUED_NO_SMTP",
      emailError: "",
    });
    return mapDispatchAlertToDto(saved);
  },

  /**
   * Real-time radar feed for the dedicated Tow Company Live Bidding Portal (?mode=tow).
   * Includes full market transparency (what other vendors are offering) so vendors can bid reasonably!
   */
  async getTowCompanyLiveFeed(providerCode, { radiusKm = 200 } = {}) {
    const providerDoc = await providerRepository.findByCode(providerCode);
    if (!providerDoc) {
      throw new NotFoundError(`Tow company provider '${providerCode}' not found`);
    }

    const eff = getEffectiveCoordinates(providerDoc);
    const providerDto = mapProviderToDto(providerDoc);

    const [openSosDocs, wonSosDocs, alertDocs] = await Promise.all([
      sosRepository.findAll({ status: "OPEN_FOR_BIDS" }),
      sosRepository.findAll({
        "lockedBid.providerCode": providerCode,
        status: { $ne: "CANCELLED" },
      }),
      dispatchRepository.findAll({ providerCode }, 30),
    ]);

    const incomingSosCalls = [];
    for (const sDoc of openSosDocs) {
      const sDto = mapSosToDto(sDoc, eff.lat, eff.lng);
      const existingBids = await bidRepository.findBySosCode(sDto.sosCode);
      const bidDtos = existingBids.map(mapBidToDto);
      const myBidDto = bidDtos.find((b) => b.providerCode === providerCode) || null;
      const distKm = sDto.distanceFromViewerKm ?? 0;

      // Always include if within radiusKm OR if this tow truck already bid OR few open calls
      if (distKm <= radiusKm || myBidDto || openSosDocs.length <= 15) {
        const suggestedEta = estimateDriveMinutes(distKm, 72, sDto.weatherCondition);
        const suggestedPrice = Math.round(
          Number(providerDoc.baseHookFee || 75) +
            Math.max(2, Number(sDto.towDistanceKm || 10)) * Number(providerDoc.perKmRate || 2.8)
        );
        const marketSummary = computeMarketSummary(bidDtos);
        const competingBids = bidDtos.map((b, idx) => ({
          bidCode: b.bidCode,
          providerCode: b.providerCode,
          providerName: b.providerName,
          label: b.providerCode === providerCode ? `${b.providerName} (You)` : b.providerName || `Tow Truck #${idx + 1}`,
          isMine: b.providerCode === providerCode,
          bidPrice: b.bidPrice,
          initialBidPrice: b.initialBidPrice,
          etaMinutes: b.etaMinutes,
          distanceToPickupKm: b.distanceToPickupKm,
          includesWinch: b.includesWinch,
          negotiationStatus: b.negotiationStatus,
          pendingCounterPrice: b.pendingCounterPrice,
          pendingCounterBy: b.pendingCounterBy,
        }));

        incomingSosCalls.push({
          ...sDto,
          distanceToPickupKm: distKm,
          suggestedEtaMinutes: suggestedEta,
          suggestedBidPrice: suggestedPrice,
          totalCompetingBids: bidDtos.length,
          marketSummary,
          competingBids,
          alreadyBid: Boolean(myBidDto),
          myBid: myBidDto,
          hasMotoristCounter: Boolean(
            myBidDto && myBidDto.negotiationStatus === "COUNTER_BY_MOTORIST" && myBidDto.pendingCounterPrice
          ),
        });
      }
    }

    // Prioritize calls where motorist sent a counter-offer to this vendor, then closest distance
    incomingSosCalls.sort((a, b) => {
      if (a.hasMotoristCounter !== b.hasMotoristCounter) return a.hasMotoristCounter ? -1 : 1;
      return a.distanceToPickupKm - b.distanceToPickupKm;
    });

    return buildTowFeedResponse({
      provider: providerDto,
      wonDispatches: wonSosDocs.map((d) => mapSosToDto(d, eff.lat, eff.lng)),
      incomingSosCalls,
      alerts: alertDocs.map(mapDispatchAlertToDto),
    });
  },

  async listAlerts({ providerCode, sosCode, unreadOnly }) {
    const filter = {};
    if (providerCode) filter.providerCode = providerCode;
    if (sosCode) filter.sosCode = sosCode;
    if (unreadOnly) filter.readAt = null;
    const docs = await dispatchRepository.findAll(filter, 50);
    return buildAlertListResponse(docs.map(mapDispatchAlertToDto));
  },

  async markAlertRead(alertCode) {
    const updated = await dispatchRepository.markRead(alertCode);
    if (!updated) throw new NotFoundError(`Dispatch alert '${alertCode}' not found`);
    return {
      success: true,
      alert: mapDispatchAlertToDto(updated),
    };
  },
};
