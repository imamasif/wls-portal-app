import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Divider,
  Grid,
  Group,
  NumberInput,
  Paper,
  Progress,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  ThemeIcon,
  Title,
} from "@mantine/core";
import {
  IconBroadcast,
  IconCheck,
  IconClock,
  IconCurrencyDollar,
  IconHeartHandshake,
  IconMapPin,
  IconNavigation,
  IconPhone,
  IconPlayerTrackNext,
  IconRefresh,
  IconSend,
  IconTruck,
  IconX,
} from "@tabler/icons-react";
import { hwyHelpApi } from "../api/hwyHelpApi";
import { formatDateTime, formatShortMoney, playAlertChime, statusMeta } from "../constants";

function googleMapsNav(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    `${lat},${lng}`
  )}&travelmode=driving`;
}

export function TowVendorPortal({
  initialProviderCode = "",
  highlightSosCode = "",
  onSwitchToMotorist,
}) {
  const [providers, setProviders] = useState([]);
  const [selectedProviderCode, setSelectedProviderCode] = useState(initialProviderCode || "");
  const [feed, setFeed] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [liveGpsActive, setLiveGpsActive] = useState(false);

  // Per-SOS local bid input state: { [sosCode]: { price, eta, note, includesWinch } }
  const [bidForms, setBidForms] = useState({});
  // Per-Bid counter-back state: { [bidCode]: { counterPrice, note } }
  const [counterForms, setCounterForms] = useState({});
  // Per-Bid price update state: { [bidCode]: price }
  const [adjustPrices, setAdjustPrices] = useState({});
  const [busyKey, setBusyKey] = useState("");

  const prevCounterCountRef = useRef(0);
  const watchIdRef = useRef(null);

  // Load all tow providers once
  useEffect(() => {
    let mounted = true;
    hwyHelpApi
      .listProviders()
      .then((list) => {
        if (!mounted) return;
        const arr = Array.isArray(list) ? list : list?.providers || [];
        const towOnly = arr.filter((p) => ["TOW_TRUCK", "ROADSIDE_TECH"].includes(p.type));
        setProviders(towOnly);
        if (!selectedProviderCode && towOnly.length > 0) {
          setSelectedProviderCode(towOnly[0].providerCode);
        }
      })
      .catch((err) => mounted && setError(err.message));
    return () => {
      mounted = false;
    };
  }, []);

  const loadFeed = async (providerCode, silent = false) => {
    if (!providerCode) return;
    if (!silent) setLoading(true);
    try {
      const data = await hwyHelpApi.getTowFeed(providerCode, 300);
      setFeed(data);
      setError("");

      // Play chime if new motorist counter-offers arrived!
      const counterCount = (data.incomingSosCalls || []).filter((c) => c.hasMotoristCounter).length;
      if (counterCount > prevCounterCountRef.current) {
        playAlertChime("info");
      }
      prevCounterCountRef.current = counterCount;

      // Seed default bid form values for any new SOS call
      setBidForms((prev) => {
        const next = { ...prev };
        (data.incomingSosCalls || []).forEach((call) => {
          if (!next[call.sosCode]) {
            const lowest = call.marketSummary?.lowestBid;
            const smartPrice = lowest ? Math.max(40, Math.round(lowest - 5)) : call.suggestedBidPrice || 100;
            next[call.sosCode] = {
              price: smartPrice,
              eta: call.suggestedEtaMinutes || 15,
              note: "Ready to roll right now — flat price guaranteed!",
              includesWinch: true,
            };
          }
        });
        return next;
      });
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedProviderCode) return;
    loadFeed(selectedProviderCode);
    const id = setInterval(() => loadFeed(selectedProviderCode, true), 3500);
    return () => clearInterval(id);
  }, [selectedProviderCode]);

  // Optional live phone GPS broadcast for the selected tow vendor
  useEffect(() => {
    if (!liveGpsActive || !selectedProviderCode || !navigator.geolocation) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        await hwyHelpApi
          .updateProviderLiveGps(selectedProviderCode, {
            cellTrackingEnabled: true,
            lat,
            lng,
            isAvailable: true,
          })
          .catch(() => {});

        // Also update active won dispatch tracking if en route
        const activeWon = (feed?.wonDispatches || []).find((w) =>
          ["EN_ROUTE_TO_PICKUP", "ARRIVED_AT_VEHICLE", "TOWING_TO_DROPOFF"].includes(w.status)
        );
        if (activeWon) {
          await hwyHelpApi
            .updateTrackingLocation(activeWon.sosCode, {
              lat,
              lng,
              speedKmh: Math.max(20, Math.round((pos.coords.speed || 18) * 3.6)),
            })
            .catch(() => {});
        }
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [liveGpsActive, selectedProviderCode]);

  const showToast = (color, msg) => {
    setToast({ color, msg });
    setTimeout(() => setToast(null), 5000);
  };

  const handlePlaceBid = async (call) => {
    const form = bidForms[call.sosCode] || {
      price: call.suggestedBidPrice || 100,
      eta: call.suggestedEtaMinutes || 15,
      note: "",
      includesWinch: true,
    };
    setBusyKey(`bid-${call.sosCode}`);
    try {
      await hwyHelpApi.submitBid({
        sosCode: call.sosCode,
        providerCode: selectedProviderCode,
        bidPrice: Number(form.price),
        etaMinutes: Number(form.eta || 15),
        includesWinch: Boolean(form.includesWinch),
        includesWarmCabSeats: 3,
        acceptsCaaReimbursement: true,
        notes: form.note || "",
      });
      playAlertChime("success");
      showToast("green", `Bid of ${formatShortMoney(form.price)} CAD sent to ${call.motoristName}!`);
      await loadFeed(selectedProviderCode, true);
    } catch (err) {
      showToast("red", err.message);
    } finally {
      setBusyKey("");
    }
  };

  const handleUpdateMyPrice = async (bid) => {
    const nextPrice = Number(adjustPrices[bid.bidCode] ?? Math.max(25, bid.bidPrice - 5));
    setBusyKey(`adj-${bid.bidCode}`);
    try {
      await hwyHelpApi.updateBidPrice(bid.bidCode, {
        bidPrice: nextPrice,
        note: `Updated bid to ${formatShortMoney(nextPrice)} CAD to give you the best deal!`,
      });
      showToast("blue", `Updated your bid to ${formatShortMoney(nextPrice)} CAD!`);
      await loadFeed(selectedProviderCode, true);
    } catch (err) {
      showToast("red", err.message);
    } finally {
      setBusyKey("");
    }
  };

  const handleCounterDecision = async (bid, decision) => {
    setBusyKey(`neg-${bid.bidCode}-${decision}`);
    try {
      const cf = counterForms[bid.bidCode] || {};
      const midPrice = Math.round((Number(bid.bidPrice) + Number(bid.pendingCounterPrice || bid.bidPrice)) / 2);
      const res = await hwyHelpApi.respondCounter(bid.bidCode, {
        actor: "VENDOR",
        decision,
        ...(decision === "COUNTER" ? { counterPrice: Number(cf.counterPrice || midPrice) } : {}),
        note: cf.note || "",
      });
      playAlertChime("success");
      showToast("green", res.message || "Negotiation response sent!");
      await loadFeed(selectedProviderCode, true);
    } catch (err) {
      showToast("red", err.message);
    } finally {
      setBusyKey("");
    }
  };

  const handleWonAction = async (sos, action) => {
    setBusyKey(`won-${sos.sosCode}-${action}`);
    try {
      if (action === "ACK") {
        await hwyHelpApi.driverAcknowledge(sos.sosCode);
        showToast("teal", "Confirmed! Motorist sees you are on the way!");
      } else if (action === "STEP") {
        await hwyHelpApi.stepTracking(sos.sosCode, 0.34);
        showToast("blue", "Live GPS position moved closer on motorist's map!");
      } else if (action === "ARRIVED") {
        await hwyHelpApi.updateTrackingLocation(sos.sosCode, {
          lat: sos.pickup.lat,
          lng: sos.pickup.lng,
          speedKmh: 5,
          phase: "ARRIVED_AT_VEHICLE",
        });
        showToast("teal", "Marked Arrived at Motorist's Car!");
      } else if (action === "TOWING") {
        const midLat = (sos.pickup.lat + sos.dropoff.lat) / 2;
        const midLng = (sos.pickup.lng + sos.dropoff.lng) / 2;
        await hwyHelpApi.updateTrackingLocation(sos.sosCode, {
          lat: midLat,
          lng: midLng,
          speedKmh: 65,
          phase: "TOWING_TO_DROPOFF",
        });
        showToast("indigo", "Marked Towing Car to Drop-Off Shop!");
      } else if (action === "COMPLETE") {
        await hwyHelpApi.completeSos(sos.sosCode);
        playAlertChime("success");
        showToast("green", "Rescue marked Safely Completed!");
      }
      await loadFeed(selectedProviderCode, true);
    } catch (err) {
      showToast("red", err.message);
    } finally {
      setBusyKey("");
    }
  };

  const incomingCalls = feed?.incomingSosCalls || [];
  const wonDispatches = feed?.wonDispatches || [];
  const activeWon = wonDispatches.filter((w) => w.status !== "COMPLETED");
  const completedWon = wonDispatches.filter((w) => w.status === "COMPLETED");
  const pendingNegotiations = incomingCalls.filter((c) => c.hasMotoristCounter);

  return (
    <Stack gap="lg">
      {/* Top Vendor Header & Company Switcher */}
      <Paper
        radius="xl"
        p="lg"
        style={{
          background: "linear-gradient(135deg, #1e293b 0%, #0f172a 60%, #0b7285 100%)",
          color: "white",
        }}
      >
        <Group justify="space-between" align="center" wrap="wrap" gap="md">
          <div>
            <Group gap="xs" mb={4}>
              <Badge color="teal" variant="filled">
                🚛 LIVE TOW VENDOR PORTAL
              </Badge>
              <Badge color="yellow" variant="filled" c="dark">
                {incomingCalls.length} Open SOS Calls
              </Badge>
              {pendingNegotiations.length > 0 && (
                <Badge color="orange" variant="filled">
                  🔔 {pendingNegotiations.length} Counter-Offer Waiting!
                </Badge>
              )}
            </Group>
            <Title order={3} c="white">
              Tow Truck Dispatch, Live Bidding & Negotiation Desk
            </Title>
            <Text size="sm" c="gray.3" mt={2}>
              See every nearby breakdown + what other tow trucks are bidding, send your price, answer counter-offers, and drive straight to the motorist!
            </Text>
          </div>

          <Group gap="sm" wrap="wrap">
            <Select
              w={290}
              radius="xl"
              size="md"
              placeholder="Choose Tow Company"
              value={selectedProviderCode}
              onChange={(v) => v && setSelectedProviderCode(v)}
              data={providers.map((p) => ({
                value: p.providerCode,
                label: `🚛 ${p.businessName} (${p.contactName})`,
              }))}
            />
            <Switch
              size="md"
              color="teal"
              label={
                <Text c="white" size="xs" fw={700}>
                  Live Phone GPS
                </Text>
              }
              checked={liveGpsActive}
              onChange={(e) => setLiveGpsActive(e.currentTarget.checked)}
            />
            <Button
              variant="light"
              color="white"
              radius="xl"
              leftSection={<IconRefresh size={16} />}
              loading={loading}
              onClick={() => loadFeed(selectedProviderCode)}
              style={{ background: "rgba(255,255,255,0.16)", color: "#fff" }}
            >
              Sync
            </Button>
          </Group>
        </Group>
      </Paper>

      {toast && (
        <Alert color={toast.color} radius="lg" withCloseButton onClose={() => setToast(null)}>
          <Text fw={700} size="sm">
            {toast.msg}
          </Text>
        </Alert>
      )}
      {error && (
        <Alert color="red" radius="lg">
          {error}
        </Alert>
      )}

      {/* SECTION 1: WON / ACTIVE DISPATCHES — HOW VENDOR REACHES MOTORIST! */}
      {activeWon.length > 0 && (
        <Stack gap="sm">
          <Group gap="xs">
            <ThemeIcon color="green" radius="xl" size="lg">
              <IconTruck size={20} />
            </ThemeIcon>
            <Title order={4}>
              🟢 Active Won Jobs — Go Reach Your Motorist! ({activeWon.length})
            </Title>
          </Group>

          {activeWon.map((sos) => {
            const meta = statusMeta(sos.status);
            const prog = sos.liveTracking?.progressPct || 10;
            return (
              <Card
                key={sos.sosCode}
                withBorder
                radius="xl"
                p="lg"
                shadow="md"
                style={{ borderWidth: 2, borderColor: "#2b8a3e", background: "#f4fce3" }}
              >
                <Group justify="space-between" align="flex-start" wrap="wrap" gap="md">
                  <Stack gap={6} style={{ flex: 1, minWidth: 260 }}>
                    <Group gap="xs" wrap="wrap">
                      <Badge color="green" size="lg" variant="filled">
                        🎉 DEAL LOCKED: {formatShortMoney(sos.lockedBid?.bidPrice)} CAD
                      </Badge>
                      <Badge color={meta.color} variant="light" size="md">
                        {meta.emoji} {meta.label}
                      </Badge>
                      <Badge color="dark" variant="outline">
                        {sos.sosCode}
                      </Badge>
                    </Group>

                    <Title order={4}>
                      {sos.motoristName} — {sos.vehicle?.year} {sos.vehicle?.color}{" "}
                      {sos.vehicle?.make} {sos.vehicle?.model}{" "}
                      {sos.vehicle?.licensePlate ? `(${sos.vehicle.licensePlate})` : ""}
                    </Title>

                    <Text size="sm">
                      📍 <b>Pickup:</b> {sos.pickup?.address} ({sos.pickup?.lat?.toFixed?.(4)},{" "}
                      {sos.pickup?.lng?.toFixed?.(4)})
                    </Text>
                    <Text size="sm">
                      🏁 <b>Drop-off:</b> {sos.dropoff?.mechanicName || sos.dropoff?.address} (
                      {sos.towDistanceKm} km tow)
                    </Text>
                    <Progress value={prog} color="teal" size="md" radius="xl" mt={4} />
                  </Stack>

                  {/* Vendor Reach & Status Buttons */}
                  <Stack gap="xs" miw={250}>
                    <Group gap="xs" grow>
                      <Button
                        component="a"
                        href={`tel:${sos.motoristPhone}`}
                        color="green"
                        radius="xl"
                        leftSection={<IconPhone size={16} />}
                      >
                        Call {sos.motoristPhone}
                      </Button>
                      <Button
                        component="a"
                        href={googleMapsNav(sos.pickup.lat, sos.pickup.lng)}
                        target="_blank"
                        rel="noreferrer"
                        color="blue"
                        radius="xl"
                        leftSection={<IconNavigation size={16} />}
                      >
                        Navigate Pickup
                      </Button>
                    </Group>

                    <Group gap="xs" wrap="wrap">
                      {!sos.lockedBid?.driverAcknowledged && (
                        <Button
                          size="xs"
                          radius="xl"
                          color="teal"
                          loading={busyKey === `won-${sos.sosCode}-ACK`}
                          onClick={() => handleWonAction(sos, "ACK")}
                        >
                          👍 Confirm On My Way
                        </Button>
                      )}
                      <Button
                        size="xs"
                        radius="xl"
                        variant="light"
                        color="blue"
                        leftSection={<IconPlayerTrackNext size={14} />}
                        loading={busyKey === `won-${sos.sosCode}-STEP`}
                        onClick={() => handleWonAction(sos, "STEP")}
                      >
                        Move GPS Closer
                      </Button>
                      <Button
                        size="xs"
                        radius="xl"
                        variant="light"
                        color="teal"
                        loading={busyKey === `won-${sos.sosCode}-ARRIVED`}
                        onClick={() => handleWonAction(sos, "ARRIVED")}
                      >
                        📍 Arrived
                      </Button>
                      <Button
                        size="xs"
                        radius="xl"
                        variant="light"
                        color="indigo"
                        loading={busyKey === `won-${sos.sosCode}-TOWING`}
                        onClick={() => handleWonAction(sos, "TOWING")}
                      >
                        🔧 Towing to Shop
                      </Button>
                      <Button
                        size="xs"
                        radius="xl"
                        color="green"
                        loading={busyKey === `won-${sos.sosCode}-COMPLETE`}
                        onClick={() => handleWonAction(sos, "COMPLETE")}
                      >
                        🎉 Safely Dropped Off
                      </Button>
                    </Group>

                    <Button
                      size="xs"
                      variant="subtle"
                      color="dark"
                      onClick={() => onSwitchToMotorist?.(sos.sosCode)}
                    >
                      👀 Preview What Motorist Sees (Step 3 Live Map) →
                    </Button>
                  </Stack>
                </Group>
              </Card>
            );
          })}
        </Stack>
      )}

      {/* SECTION 2: INCOMING OPEN SOS CALLS WITH FULL MARKET TRANSPARENCY & NEGOTIATION */}
      <Stack gap="sm">
        <Group justify="space-between" wrap="wrap">
          <Group gap="xs">
            <ThemeIcon color="blue" radius="xl" size="lg">
              <IconBroadcast size={20} />
            </ThemeIcon>
            <div>
              <Title order={4}>
                📡 Incoming Stranded Motorist Calls ({incomingCalls.length})
              </Title>
              <Text size="xs" c="dimmed">
                See what other tow trucks are bidding so you can place a fair, competitive price!
              </Text>
            </div>
          </Group>
        </Group>

        {incomingCalls.length === 0 ? (
          <Card withBorder radius="xl" p="xl" ta="center">
            <Text fz={40}>📻</Text>
            <Title order={4} mt="xs">
              No Open SOS Calls Waiting For Bids Right Now
            </Title>
            <Text size="sm" c="dimmed" mt={4}>
              When a stranded motorist submits Step 1, their breakdown appears here within 3 seconds!
            </Text>
            <Button
              mt="md"
              radius="xl"
              variant="light"
              onClick={() => onSwitchToMotorist?.("")}
            >
              Switch to Motorist View to Create a Test SOS →
            </Button>
          </Card>
        ) : (
          incomingCalls.map((call) => {
            const form = bidForms[call.sosCode] || {
              price: call.suggestedBidPrice || 100,
              eta: call.suggestedEtaMinutes || 15,
              note: "",
              includesWinch: true,
            };
            const myBid = call.myBid;
            const market = call.marketSummary || {};
            const competingBids = call.competingBids || [];
            const isHighlighted = highlightSosCode && highlightSosCode === call.sosCode;
            const hasCounter = Boolean(call.hasMotoristCounter && myBid);
            const midCounter = hasCounter
              ? Math.round((Number(myBid.bidPrice) + Number(myBid.pendingCounterPrice)) / 2)
              : 90;
            const cForm = counterForms[myBid?.bidCode] || { counterPrice: midCounter, note: "" };

            return (
              <Card
                key={call.sosCode}
                withBorder
                radius="xl"
                p="lg"
                shadow="sm"
                style={{
                  borderWidth: hasCounter || isHighlighted ? 2 : 1,
                  borderColor: hasCounter ? "#f59f00" : isHighlighted ? "#1971c2" : "#dee2e6",
                  background: hasCounter ? "#fffbeb" : "#ffffff",
                }}
              >
                <Grid gutter="lg">
                  {/* Left: Motorist Breakdown Info + Market Competition Table */}
                  <Grid.Col span={{ base: 12, lg: 7 }}>
                    <Stack gap="xs">
                      <Group gap="xs" wrap="wrap">
                        <Badge color="red" variant="filled">
                          🚨 {call.sosCode}
                        </Badge>
                        <Badge color="blue" variant="light">
                          📍 {call.distanceToPickupKm} km from you
                        </Badge>
                        <Badge color="teal" variant="light">
                          🛣️ {call.towDistanceKm} km tow
                        </Badge>
                        {(call.issueTypes || [call.issueType]).map((iss) => (
                          <Badge key={iss} color="orange" variant="light">
                            {iss.replaceAll("_", " ")}
                          </Badge>
                        ))}
                      </Group>

                      <Title order={4}>
                        {call.vehicle?.year} {call.vehicle?.color} {call.vehicle?.make}{" "}
                        {call.vehicle?.model} ({call.vehicle?.drivetrain})
                      </Title>

                      <Text size="sm">
                        👤 <b>{call.motoristName}</b> ({call.motoristPhone}) • 📍{" "}
                        {call.pickup?.address} → 🏁 {call.dropoff?.mechanicName || call.dropoff?.address}
                      </Text>

                      {call.issueDescription && (
                        <Text size="xs" c="dimmed" fs="italic">
                          Motorist note: "{call.issueDescription}"
                        </Text>
                      )}

                      {/* MARKET TRANSPARENCY BOX — VENDOR SEES WHAT OTHERS ARE OFFERING! */}
                      <Paper withBorder radius="lg" p="sm" bg="blue.0" mt="xs">
                        <Group justify="space-between" mb={6} wrap="wrap">
                          <Text size="xs" fw={800} c="blue.9" tt="uppercase">
                            📊 Live Market Bids (What Other Tow Trucks Are Offering)
                          </Text>
                          {market.totalBids > 0 ? (
                            <Group gap={6}>
                              <Badge size="sm" color="teal" variant="filled">
                                Lowest: {formatShortMoney(market.lowestBid)}
                              </Badge>
                              <Badge size="sm" color="blue" variant="light">
                                Avg: {formatShortMoney(market.averageBid)}
                              </Badge>
                              <Badge size="sm" color="gray" variant="light">
                                {market.totalBids} {market.totalBids === 1 ? "Bid" : "Bids"}
                              </Badge>
                            </Group>
                          ) : (
                            <Badge size="sm" color="green" variant="light">
                              Be the FIRST to bid!
                            </Badge>
                          )}
                        </Group>

                        {competingBids.length > 0 ? (
                          <Table fz="xs" verticalSpacing={4} bg="white" style={{ borderRadius: 8 }}>
                            <Table.Thead>
                              <Table.Tr>
                                <Table.Th>Tow Company</Table.Th>
                                <Table.Th>Offer Price</Table.Th>
                                <Table.Th>ETA</Table.Th>
                                <Table.Th>Status</Table.Th>
                              </Table.Tr>
                            </Table.Thead>
                            <Table.Tbody>
                              {competingBids.map((cb) => (
                                <Table.Tr
                                  key={cb.bidCode}
                                  style={{
                                    background: cb.isMine ? "#e7f5ff" : undefined,
                                    fontWeight: cb.isMine ? 700 : 400,
                                  }}
                                >
                                  <Table.Td>{cb.label}</Table.Td>
                                  <Table.Td fw={800} c={cb.bidPrice === market.lowestBid ? "teal.8" : "dark"}>
                                    {formatShortMoney(cb.bidPrice)} CAD
                                  </Table.Td>
                                  <Table.Td>{cb.etaMinutes} min</Table.Td>
                                  <Table.Td>
                                    {cb.negotiationStatus === "COUNTER_BY_MOTORIST" ? (
                                      <Badge size="xs" color="orange">
                                        Negotiating ({formatShortMoney(cb.pendingCounterPrice)})
                                      </Badge>
                                    ) : cb.negotiationStatus === "COUNTER_BY_VENDOR" ? (
                                      <Badge size="xs" color="teal">
                                        Countered {formatShortMoney(cb.bidPrice)}
                                      </Badge>
                                    ) : (
                                      <Badge size="xs" color="gray" variant="light">
                                        Active Bid
                                      </Badge>
                                    )}
                                  </Table.Td>
                                </Table.Tr>
                              ))}
                            </Table.Tbody>
                          </Table>
                        ) : (
                          <Text size="xs" c="blue.8">
                            No competing bids yet! Suggested fair price based on {call.towDistanceKm} km tow:{" "}
                            <b>{formatShortMoney(call.suggestedBidPrice)} CAD</b>.
                          </Text>
                        )}
                      </Paper>
                    </Stack>
                  </Grid.Col>

                  {/* Right: Place Bid OR Negotiate Motorist Counter-Offer */}
                  <Grid.Col span={{ base: 12, lg: 5 }}>
                    {!myBid ? (
                      <Paper withBorder radius="lg" p="md" bg="gray.0">
                        <Text fw={800} size="sm" mb="xs">
                          💵 Submit Your Bid Price
                        </Text>
                        <Stack gap="xs">
                          <Group grow>
                            <NumberInput
                              label="Your Bid (CAD)"
                              prefix="$"
                              min={20}
                              max={2000}
                              value={form.price}
                              onChange={(v) =>
                                setBidForms((prev) => ({
                                  ...prev,
                                  [call.sosCode]: { ...form, price: Number(v || 20) },
                                }))
                              }
                            />
                            <NumberInput
                              label="ETA (mins)"
                              min={3}
                              max={180}
                              value={form.eta}
                              onChange={(v) =>
                                setBidForms((prev) => ({
                                  ...prev,
                                  [call.sosCode]: { ...form, eta: Number(v || 15) },
                                }))
                              }
                            />
                          </Group>

                          {/* 1-tap competitive pricing helper */}
                          {market.lowestBid && (
                            <Group gap={6}>
                              <Button
                                size="xs"
                                variant="light"
                                color="teal"
                                radius="xl"
                                onClick={() =>
                                  setBidForms((prev) => ({
                                    ...prev,
                                    [call.sosCode]: {
                                      ...form,
                                      price: Math.max(25, Math.round(market.lowestBid - 5)),
                                    },
                                  }))
                                }
                              >
                                Beat Lowest ({formatShortMoney(Math.max(25, Math.round(market.lowestBid - 5)))})
                              </Button>
                              <Button
                                size="xs"
                                variant="light"
                                color="blue"
                                radius="xl"
                                onClick={() =>
                                  setBidForms((prev) => ({
                                    ...prev,
                                    [call.sosCode]: { ...form, price: Math.round(market.lowestBid) },
                                  }))
                                }
                              >
                                Match Lowest ({formatShortMoney(market.lowestBid)})
                              </Button>
                            </Group>
                          )}

                          <TextInput
                            label="Message to Motorist"
                            size="xs"
                            value={form.note}
                            onChange={(e) =>
                              setBidForms((prev) => ({
                                ...prev,
                                [call.sosCode]: { ...form, note: e.target.value },
                              }))
                            }
                          />

                          <Button
                            size="md"
                            radius="xl"
                            color="blue"
                            fullWidth
                            leftSection={<IconSend size={17} />}
                            loading={busyKey === `bid-${call.sosCode}`}
                            onClick={() => handlePlaceBid(call)}
                          >
                            Send {formatShortMoney(form.price)} Bid Now
                          </Button>
                        </Stack>
                      </Paper>
                    ) : hasCounter ? (
                      /* URGENT NEGOTIATION CARD — MOTORIST SENT COUNTER-OFFER! */
                      <Paper
                        withBorder
                        radius="lg"
                        p="md"
                        style={{ background: "#fff9db", border: "2px solid #f59f00" }}
                      >
                        <Group justify="space-between" mb={6}>
                          <Badge color="orange" variant="filled" size="md">
                            🤝 MOTORIST COUNTER-OFFER!
                          </Badge>
                          <Text size="xs" fw={700} c="dimmed">
                            Your Quote: {formatShortMoney(myBid.bidPrice)}
                          </Text>
                        </Group>

                        <Text fz={28} fw={900} c="orange.9" lh={1.1}>
                          Motorist Offers {formatShortMoney(myBid.pendingCounterPrice)} CAD
                        </Text>
                        {myBid.pendingCounterNote && (
                          <Text size="xs" fs="italic" mt={4} c="dark">
                            "{myBid.pendingCounterNote}"
                          </Text>
                        )}
                        <Text size="xs" c="teal.9" fw={700} mt={6} mb="sm">
                          ✅ Click "Agree" below and this deal LOCKS immediately at{" "}
                          {formatShortMoney(myBid.pendingCounterPrice)} CAD!
                        </Text>

                        <Stack gap="xs">
                          <Button
                            size="md"
                            radius="xl"
                            color="green"
                            fullWidth
                            leftSection={<IconCheck size={18} />}
                            loading={busyKey === `neg-${myBid.bidCode}-ACCEPT`}
                            onClick={() => handleCounterDecision(myBid, "ACCEPT")}
                          >
                            Agree to {formatShortMoney(myBid.pendingCounterPrice)} — Deal Done!
                          </Button>

                          <Divider label="Or Meet In The Middle" labelPosition="center" />

                          <Group gap="xs" wrap="nowrap">
                            <NumberInput
                              size="sm"
                              prefix="$"
                              min={20}
                              max={2000}
                              w={110}
                              value={cForm.counterPrice}
                              onChange={(v) =>
                                setCounterForms((prev) => ({
                                  ...prev,
                                  [myBid.bidCode]: { ...cForm, counterPrice: Number(v || 20) },
                                }))
                              }
                            />
                            <Button
                              size="sm"
                              radius="xl"
                              variant="light"
                              color="blue"
                              style={{ flex: 1 }}
                              leftSection={<IconHeartHandshake size={16} />}
                              loading={busyKey === `neg-${myBid.bidCode}-COUNTER`}
                              onClick={() => handleCounterDecision(myBid, "COUNTER")}
                            >
                              Counter {formatShortMoney(cForm.counterPrice)}
                            </Button>
                            <Button
                              size="sm"
                              radius="xl"
                              variant="subtle"
                              color="red"
                              loading={busyKey === `neg-${myBid.bidCode}-DECLINE`}
                              onClick={() => handleCounterDecision(myBid, "DECLINE")}
                            >
                              Decline
                            </Button>
                          </Group>
                        </Stack>
                      </Paper>
                    ) : (
                      /* ALREADY BID — ALLOW VENDOR TO LOWER/UPDATE PRICE AFTER SEEING COMPETITORS! */
                      <Paper withBorder radius="lg" p="md" bg="teal.0">
                        <Group justify="space-between" mb={6}>
                          <Badge color="teal" variant="filled">
                            ✓ Your Bid Is Live
                          </Badge>
                          <Text fw={900} fz={22} c="teal.9">
                            {formatShortMoney(myBid.bidPrice)} CAD
                          </Text>
                        </Group>
                        <Text size="xs" c="teal.9" mb="sm">
                          {myBid.negotiationStatus === "COUNTER_BY_VENDOR"
                            ? "You sent a counter-offer — waiting for motorist to accept!"
                            : "Waiting for motorist to accept or send you a counter-offer. Want to lower your bid to beat rivals?"}
                        </Text>

                        <Group gap="xs" wrap="nowrap">
                          <NumberInput
                            size="sm"
                            prefix="$"
                            min={20}
                            max={2000}
                            w={115}
                            value={adjustPrices[myBid.bidCode] ?? Math.max(25, myBid.bidPrice - 5)}
                            onChange={(v) =>
                              setAdjustPrices((prev) => ({
                                ...prev,
                                [myBid.bidCode]: Number(v || 25),
                              }))
                            }
                          />
                          <Button
                            size="sm"
                            radius="xl"
                            color="teal"
                            style={{ flex: 1 }}
                            loading={busyKey === `adj-${myBid.bidCode}`}
                            onClick={() => handleUpdateMyPrice(myBid)}
                          >
                            Update My Bid Price
                          </Button>
                        </Group>

                        <Button
                          mt="xs"
                          size="xs"
                          variant="subtle"
                          color="dark"
                          fullWidth
                          onClick={() => onSwitchToMotorist?.(call.sosCode)}
                        >
                          Switch to Motorist View to Negotiate / Accept →
                        </Button>
                      </Paper>
                    )}
                  </Grid.Col>
                </Grid>
              </Card>
            );
          })
        )}
      </Stack>

      {/* Completed Vendor Jobs Summary */}
      {completedWon.length > 0 && (
        <Card withBorder radius="xl" p="md" bg="gray.0">
          <Text fw={700} size="sm" mb="xs">
            ✅ Completed Rescues By {feed?.provider?.businessName} ({completedWon.length})
          </Text>
          <Group gap="xs" wrap="wrap">
            {completedWon.slice(0, 6).map((c) => (
              <Badge key={c.sosCode} size="md" color="green" variant="light">
                {c.sosCode} • {c.motoristName} • {formatShortMoney(c.lockedBid?.bidPrice)} CAD
              </Badge>
            ))}
          </Group>
        </Card>
      )}
    </Stack>
  );
}
