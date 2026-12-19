import crypto from "node:crypto";
import { AppError, ConflictError, NotFoundError } from "../../shared/errors.js";
import {
  computeHeadingDeg,
  estimateDriveMinutes,
  formatArrivalClock,
  haversineKm,
} from "../../shared/geo.js";
import { dispatchUseCase } from "../dispatch/dispatch.usecase.js";
import { getEffectiveCoordinates } from "../providers/provider.mapper.js";
import { providerRepository } from "../providers/provider.repository.js";
import { mapSosToDto } from "../sos/sos.mapper.js";
import { sosRepository } from "../sos/sos.repository.js";
import { buildBidListResponse, buildCommitBidResponse } from "./bid.dto.js";
import { mapBidToDto } from "./bid.mapper.js";
import { bidRepository } from "./bid.repository.js";

export const bidUseCase = {
  async listBySos(sosCode) {
    const bids = await bidRepository.findBySosCode(sosCode);
    return buildBidListResponse(sosCode, bids.map(mapBidToDto));
  },

  async submitBid(payload) {
    const sos = await sosRepository.findByCode(payload.sosCode);
    if (!sos) throw new NotFoundError(`SOS request ${payload.sosCode} not found`);
    if (sos.status !== "OPEN_FOR_BIDS") {
      throw new ConflictError("This SOS request is already locked with a tow truck or closed.");
    }

    const provider = await providerRepository.findByCode(payload.providerCode);
    if (!provider) throw new NotFoundError(`Tow truck provider ${payload.providerCode} not found`);
    if (!["TOW_TRUCK", "ROADSIDE_TECH"].includes(provider.type)) {
      throw new AppError("Only Tow Truck or Roadside Tech accounts can submit rescue bids.", 400);
    }

    const eff = getEffectiveCoordinates(provider);
    const distanceToPickupKm = haversineKm(eff.lat, eff.lng, sos.pickup.lat, sos.pickup.lng);
    const computedEta =
      payload.etaMinutes || estimateDriveMinutes(distanceToPickupKm, 74, sos.weatherCondition);

    const bidCode = `BID-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const roundedPrice = Number(payload.bidPrice.toFixed(2));
    const created = await bidRepository.create({
      bidCode,
      sosCode: sos.sosCode,
      providerCode: provider.providerCode,
      providerName: provider.businessName,
      driverName: provider.contactName,
      driverPhone: provider.phone,
      providerRating: provider.rating,
      truckType: provider.truckType || "Flatbed Tow Truck",
      truckPlate: provider.truckPlate || "",
      towStartLocation: {
        lat: eff.lat,
        lng: eff.lng,
        locationSource: eff.locationSource,
      },
      distanceToPickupKm,
      initialBidPrice: roundedPrice,
      bidPrice: roundedPrice,
      etaMinutes: computedEta,
      includesWinch: payload.includesWinch,
      includesWarmCabSeats: payload.includesWarmCabSeats,
      acceptsCaaReimbursement: payload.acceptsCaaReimbursement,
      notes: payload.notes,
      negotiationStatus: "NONE",
      negotiationHistory: [
        {
          actor: "VENDOR",
          action: "INITIAL_BID",
          amount: roundedPrice,
          note: payload.notes || "Initial tow quote submitted",
          createdAt: new Date(),
        },
      ],
      status: "PENDING",
    });

    return {
      success: true,
      bid: mapBidToDto(created),
    };
  },

  /**
   * Motorist (or Vendor) proposes a counter-offer price before committing!
   * Example: Vendor offered $100, Motorist counters $85. If Vendor agrees -> Deal Done!
   */
  async proposeCounter(bidCode, { actor = "MOTORIST", proposedPrice, note = "" }) {
    const bid = await bidRepository.findByCode(bidCode);
    if (!bid) throw new NotFoundError(`Bid ${bidCode} not found`);
    if (bid.status !== "PENDING") {
      throw new ConflictError("This bid is no longer open for negotiation.");
    }

    const sos = await sosRepository.findByCode(bid.sosCode);
    if (!sos) throw new NotFoundError(`SOS ${bid.sosCode} not found`);
    if (sos.status !== "OPEN_FOR_BIDS") {
      throw new ConflictError("This SOS request is already locked with a tow truck.");
    }

    const cleanPrice = Number(Number(proposedPrice).toFixed(2));
    const nextNegStatus = actor === "MOTORIST" ? "COUNTER_BY_MOTORIST" : "COUNTER_BY_VENDOR";

    const updateDoc = {
      $set: {
        initialBidPrice: bid.initialBidPrice ?? bid.bidPrice,
        negotiationStatus: nextNegStatus,
        pendingCounterPrice: cleanPrice,
        pendingCounterBy: actor,
        pendingCounterNote: note,
        ...(actor === "VENDOR" ? { bidPrice: cleanPrice } : {}),
      },
      $push: {
        negotiationHistory: {
          actor,
          action: "COUNTER_OFFER",
          amount: cleanPrice,
          note:
            note ||
            (actor === "MOTORIST"
              ? `Motorist offered $${cleanPrice} CAD (deal locks if you agree!)`
              : `Tow vendor countered at $${cleanPrice} CAD`),
          createdAt: new Date(),
        },
      },
    };

    const updated = await bidRepository.updateByCode(bidCode, updateDoc);
    const updatedDto = mapBidToDto(updated);

    if (actor === "MOTORIST") {
      await dispatchUseCase
        .notifyCounterOfferToVendor(mapSosToDto(sos), updatedDto, cleanPrice, note)
        .catch(() => {});
    }

    return {
      success: true,
      message:
        actor === "MOTORIST"
          ? `Your $${cleanPrice} CAD counter-offer was sent to ${updatedDto.providerName}! If they agree, your deal locks automatically.`
          : `Your $${cleanPrice} CAD counter-offer was sent to the motorist!`,
      bid: updatedDto,
    };
  },

  /**
   * Vendor (or Motorist) responds to an active counter-offer:
   * - ACCEPT: updates bidPrice to the agreed counter price & immediately locks the deal!
   * - COUNTER: sends a new counter-offer price back to the other party!
   * - DECLINE: declines the counter while keeping the bid open at its previous price!
   */
  async respondToCounter(bidCode, { actor = "VENDOR", decision, counterPrice, note = "" }) {
    const bid = await bidRepository.findByCode(bidCode);
    if (!bid) throw new NotFoundError(`Bid ${bidCode} not found`);
    if (bid.status !== "PENDING") {
      throw new ConflictError("This bid is no longer open for negotiation.");
    }

    const sos = await sosRepository.findByCode(bid.sosCode);
    if (!sos) throw new NotFoundError(`SOS ${bid.sosCode} not found`);
    if (sos.status !== "OPEN_FOR_BIDS") {
      throw new ConflictError("This SOS request is already locked with a tow truck.");
    }

    if (decision === "ACCEPT") {
      const agreedPrice = Number(
        (bid.pendingCounterPrice !== null && bid.pendingCounterPrice !== undefined
          ? bid.pendingCounterPrice
          : bid.bidPrice
        ).toFixed(2)
      );

      await bidRepository.updateByCode(bidCode, {
        $set: {
          initialBidPrice: bid.initialBidPrice ?? bid.bidPrice,
          bidPrice: agreedPrice,
          negotiationStatus: "AGREED",
          pendingCounterPrice: null,
          pendingCounterBy: null,
          pendingCounterNote: "",
        },
        $push: {
          negotiationHistory: {
            actor,
            action: "ACCEPTED_DEAL",
            amount: agreedPrice,
            note: note || `${actor === "VENDOR" ? "Tow vendor" : "Motorist"} agreed to $${agreedPrice} CAD — Deal Done!`,
            createdAt: new Date(),
          },
        },
      });

      return this.commitAndLockBid(bidCode);
    }

    if (decision === "COUNTER") {
      if (!counterPrice || Number(counterPrice) < 20) {
        throw new AppError("Please enter a valid counter price (minimum $20).", 400);
      }
      return this.proposeCounter(bidCode, {
        actor,
        proposedPrice: Number(counterPrice),
        note,
      });
    }

    // DECLINE
    const updated = await bidRepository.updateByCode(bidCode, {
      $set: {
        negotiationStatus: "DECLINED",
        pendingCounterPrice: null,
        pendingCounterBy: null,
        pendingCounterNote: note || "",
      },
      $push: {
        negotiationHistory: {
          actor,
          action: "DECLINED_COUNTER",
          amount: Number(bid.bidPrice),
          note: note || `Kept offer at $${bid.bidPrice} CAD`,
          createdAt: new Date(),
        },
      },
    });

    return {
      success: true,
      message: `Counter-offer declined. Standing offer remains $${updated.bidPrice} CAD.`,
      bid: mapBidToDto(updated),
    };
  },

  /**
   * Allows a Tow Vendor to adjust/lower their own bid price after seeing competing offers!
   */
  async updateBidPrice(bidCode, { bidPrice, etaMinutes, note = "" }) {
    const bid = await bidRepository.findByCode(bidCode);
    if (!bid) throw new NotFoundError(`Bid ${bidCode} not found`);
    if (bid.status !== "PENDING") {
      throw new ConflictError("Cannot update price on a bid that is no longer pending.");
    }

    const cleanPrice = Number(Number(bidPrice).toFixed(2));
    const updates = {
      $set: {
        initialBidPrice: bid.initialBidPrice ?? bid.bidPrice,
        bidPrice: cleanPrice,
        ...(etaMinutes ? { etaMinutes: Number(etaMinutes) } : {}),
        ...(note ? { notes: note } : {}),
      },
      $push: {
        negotiationHistory: {
          actor: "VENDOR",
          action: "PRICE_UPDATED",
          amount: cleanPrice,
          note: note || `Vendor updated bid to $${cleanPrice} CAD to stay competitive`,
          createdAt: new Date(),
        },
      },
    };

    const updated = await bidRepository.updateByCode(bidCode, updates);
    return {
      success: true,
      message: `Bid updated to $${cleanPrice} CAD!`,
      bid: mapBidToDto(updated),
    };
  },

  /**
   * Requests instant competitive bids from nearest available / cell-GPS roaming tow trucks
   * within the motorist's selected circumference based on pickup -> drop-off distance.
   */
  async requestNearbyOffers(sosCode) {
    const sos = await sosRepository.findByCode(sosCode);
    if (!sos) throw new NotFoundError(`SOS request ${sosCode} not found`);
    if (sos.status !== "OPEN_FOR_BIDS") {
      const existing = await bidRepository.findBySosCode(sosCode);
      return buildBidListResponse(sosCode, existing.map(mapBidToDto));
    }

    const existingBids = await bidRepository.findBySosCode(sosCode);
    const alreadyBidCodes = new Set(existingBids.map((b) => b.providerCode));

    const allTowDocs = await providerRepository.findAll({
      type: { $in: ["TOW_TRUCK", "ROADSIDE_TECH"] },
      isAvailable: true,
    });

    const candidates = allTowDocs
      .filter((p) => !alreadyBidCodes.has(p.providerCode))
      .map((p) => {
        const eff = getEffectiveCoordinates(p);
        const distToPickup = haversineKm(eff.lat, eff.lng, sos.pickup.lat, sos.pickup.lng);
        return { p, eff, distToPickup };
      })
      .sort((a, b) => a.distToPickup - b.distToPickup);

    // Pick up to 3 closest trucks inside circumference (or fallback to 3 closest trucks if user is in another city!)
    const inRadius = candidates.filter((c) => c.distToPickup <= (sos.searchRadiusKm || 100));
    const chosen = (inRadius.length ? inRadius : candidates).slice(0, 3);

    const towKm = Math.max(2, Number(sos.towDistanceKm || 12));
    for (let idx = 0; idx < chosen.length; idx += 1) {
      const { p, eff, distToPickup } = chosen[idx];
      // If user is testing from a far-away real GPS, place simulated approach cleanly within 7-19 km
      const realisticApproachKm = distToPickup > 250 ? Number((7.5 + idx * 4.2).toFixed(1)) : distToPickup;
      const startLat =
        distToPickup > 250 ? Number((sos.pickup.lat + (idx === 0 ? 0.055 : idx === 1 ? -0.048 : 0.072)).toFixed(5)) : eff.lat;
      const startLng =
        distToPickup > 250 ? Number((sos.pickup.lng + (idx === 0 ? -0.062 : idx === 1 ? 0.085 : 0.044)).toFixed(5)) : eff.lng;

      const baseHook = Number(p.baseHookFee || 75);
      const perKm = Number(p.perKmRate || 2.8);
      const winterBonus = sos.weatherCondition === "BLIZZARD_BLACK_ICE" ? 18 : sos.weatherCondition === "SNOW_WINDY" ? 8 : 0;
      const bidPrice = Number((baseHook + towKm * perKm + winterBonus).toFixed(0));
      const etaMinutes = estimateDriveMinutes(realisticApproachKm, 72, sos.weatherCondition);
      const bidCode = `BID-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

      await bidRepository.create({
        bidCode,
        sosCode: sos.sosCode,
        providerCode: p.providerCode,
        providerName: p.businessName,
        driverName: p.contactName,
        driverPhone: p.phone,
        providerRating: p.rating,
        truckType: p.truckType || "Flatbed Tow Truck",
        truckPlate: p.truckPlate || "",
        towStartLocation: {
          lat: startLat,
          lng: startLng,
          locationSource: eff.locationSource,
        },
        distanceToPickupKm: realisticApproachKm,
        initialBidPrice: bidPrice,
        bidPrice,
        etaMinutes,
        includesWinch: idx === 0 || sos.issueType === "SNOW_DITCH_WINCH",
        includesWarmCabSeats: idx === 0 ? 4 : idx === 1 ? 3 : 2,
        acceptsCaaReimbursement: Boolean(p.acceptsCaaAaa),
        notes: `Ready to tow your ${sos.vehicle.color} ${sos.vehicle.make} ${sos.vehicle.model} directly to ${sos.dropoff.mechanicName || sos.dropoff.address}. Flat price guaranteed!`,
        negotiationStatus: "NONE",
        negotiationHistory: [
          {
            actor: "VENDOR",
            action: "INITIAL_BID",
            amount: bidPrice,
            note: "Initial tow quote submitted",
            createdAt: new Date(),
          },
        ],
        status: "PENDING",
      });
    }

    const updatedBids = await bidRepository.findBySosCode(sosCode);
    return buildBidListResponse(sosCode, updatedBids.map(mapBidToDto));
  },

  /**
   * Motorist selects a bid -> atomically locks SOS + rejects other bids + starts live countdown timer & notifies winning tow truck!
   */
  async commitAndLockBid(bidCode) {
    const bid = await bidRepository.findByCode(bidCode);
    if (!bid) throw new NotFoundError(`Bid ${bidCode} not found`);

    const sos = await sosRepository.findByCode(bid.sosCode);
    if (!sos) throw new NotFoundError(`SOS ${bid.sosCode} not found`);
    if (sos.status !== "OPEN_FOR_BIDS") {
      throw new ConflictError(`SOS ${bid.sosCode} is already locked (${sos.status}).`);
    }

    const startLat = bid.towStartLocation.lat;
    const startLng = bid.towStartLocation.lng;
    const distanceRemainingKm = haversineKm(startLat, startLng, sos.pickup.lat, sos.pickup.lng);
    const etaMinutes = bid.etaMinutes || estimateDriveMinutes(distanceRemainingKm, 74, sos.weatherCondition);
    const now = new Date();
    const estimatedArrivalAt = new Date(now.getTime() + etaMinutes * 60000);

    const originalBidPrice = Number(bid.initialBidPrice ?? bid.bidPrice);
    const finalBidPrice = Number(bid.bidPrice);
    const negotiatedSavings = Number(Math.max(0, originalBidPrice - finalBidPrice).toFixed(2));

    const lockedBidData = {
      bidCode: bid.bidCode,
      providerCode: bid.providerCode,
      providerName: bid.providerName,
      driverName: bid.driverName,
      driverPhone: bid.driverPhone,
      truckType: bid.truckType,
      truckPlate: bid.truckPlate,
      originalBidPrice,
      bidPrice: finalBidPrice,
      negotiatedSavings,
      etaMinutes,
      lockedAt: now,
      estimatedArrivalAt,
      driverNotifiedAt: now,
      driverAcknowledged: false,
      driverAcknowledgedAt: null,
    };

    const initialTracking = {
      active: true,
      phase: "EN_ROUTE_TO_PICKUP",
      startLat,
      startLng,
      towLat: startLat,
      towLng: startLng,
      targetLat: sos.pickup.lat,
      targetLng: sos.pickup.lng,
      targetLabel: sos.pickup.address,
      headingDeg: computeHeadingDeg(startLat, startLng, sos.pickup.lat, sos.pickup.lng),
      speedKmh: 74,
      progressPct: 6,
      distanceRemainingKm,
      etaMinutes,
      estimatedArrivalAt,
      estimatedArrivalClock: formatArrivalClock(etaMinutes),
      locationSource: bid.towStartLocation.locationSource || "CELL_GPS_LIVE",
      lastUpdatedAt: now,
    };

    const updatedSos = await sosRepository.atomicLockBid(sos.sosCode, lockedBidData, initialTracking);
    if (!updatedSos) {
      throw new ConflictError("Another bid was already committed for this SOS request.");
    }

    const winningBid = await bidRepository.markBidAcceptedAndRejectOthers(sos.sosCode, bid.bidCode);
    await dispatchUseCase.notifyWinningTowCompanyOnBidLocked(mapSosToDto(updatedSos), mapBidToDto(winningBid)).catch(() => {});

    return buildCommitBidResponse({
      sos: mapSosToDto(updatedSos),
      winningBid: mapBidToDto(winningBid),
    });
  },
};
