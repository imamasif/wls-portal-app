import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Badge,
  Box,
  Button,
  Container,
  Group,
  Paper,
  SegmentedControl,
  Stack,
  Stepper,
  Text,
  ThemeIcon,
  Title,
} from "@mantine/core";
import {
  IconCar,
  IconCheck,
  IconCreditCard,
  IconHeartHandshake,
  IconHistory,
  IconMapPin,
  IconPlus,
  IconTruck,
} from "@tabler/icons-react";
import { hwyHelpApi } from "./api/hwyHelpApi";
import { DEFAULT_GPS, formatShortMoney, playAlertChime } from "./constants";
import { RescueHistoryView } from "./components/RescueHistoryView";
import { Step1RequestHelp } from "./components/Step1RequestHelp";
import { Step2BidsAndNegotiate } from "./components/Step2BidsAndNegotiate";
import { Step3LiveTracking } from "./components/Step3LiveTracking";
import { Step4PaymentAndReceipt } from "./components/Step4PaymentAndReceipt";
import { TowVendorPortal } from "./components/TowVendorPortal";

function readUrlParams() {
  try {
    const p = new URLSearchParams(window.location.search);
    return {
      mode: p.get("mode") || "motorist",
      provider: p.get("provider") || "",
      sos: p.get("sos") || "",
    };
  } catch {
    return { mode: "motorist", provider: "", sos: "" };
  }
}

export function HwyHelpApp() {
  const initialParams = readUrlParams();

  // Top-level view: "motorist" | "tow" | "history"
  const [viewMode, setViewMode] = useState(
    initialParams.mode === "tow"
      ? "tow"
      : initialParams.mode === "history"
        ? "history"
        : "motorist"
  );
  const [vendorProviderCode, setVendorProviderCode] = useState(initialParams.provider || "");

  // Motorist 4-step wizard state (0=Step 1, 1=Step 2, 2=Step 3, 3=Step 4)
  const [activeStep, setActiveStep] = useState(0);
  const [pickup, setPickup] = useState(DEFAULT_GPS);
  const [dropoff, setDropoff] = useState(null);
  const [searchRadiusKm, setSearchRadiusKm] = useState(100);
  const [gpsStatus, setGpsStatus] = useState("ready");

  const [nearbyMechanics, setNearbyMechanics] = useState([]);
  const [nearbyTrucks, setNearbyTrucks] = useState([]);

  const [activeSos, setActiveSos] = useState(null);
  const [bids, setBids] = useState([]);
  const [marketSummary, setMarketSummary] = useState(null);
  const [paymentReceipt, setPaymentReceipt] = useState(null);

  const [submittingSos, setSubmittingSos] = useState(false);
  const [loadingBids, setLoadingBids] = useState(false);
  const [bannerNotice, setBannerNotice] = useState(null);

  const prevStatusRef = useRef(null);
  const prevBidCountRef = useRef(0);

  const showNotice = (color, msg) => {
    setBannerNotice({ color, msg });
    setTimeout(() => setBannerNotice(null), 6000);
  };

  // Auto-detect live GPS on mount (gracefully keeps Ontario Hwy 7/401 default if declined)
  const handleUseLiveGps = () => {
    if (!navigator.geolocation) {
      showNotice("blue", "GPS not supported in this browser — tap anywhere on the map to place your pin!");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setPickup({
          lat,
          lng,
          address: `Live GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        });
        setGpsStatus("locked");
      },
      () => {
        setGpsStatus("ready");
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  useEffect(() => {
    handleUseLiveGps();
  }, []);

  // Load nearby shops & tow trucks whenever pickup or radius changes
  useEffect(() => {
    let cancelled = false;
    hwyHelpApi
      .getNearbyProviders({
        lat: pickup.lat,
        lng: pickup.lng,
        radiusKm: Math.max(searchRadiusKm, 150),
        type: "ALL",
      })
      .then((res) => {
        if (cancelled) return;
        const mechs = res?.mechanics || [];
        const trucks = [...(res?.towTrucks || []), ...(res?.roadsideTechs || [])];
        if (mechs.length > 0) {
          setNearbyMechanics(mechs);
          setNearbyTrucks(trucks);
        } else {
          // Fallback to listing all seeded providers if user's real GPS is outside Ontario corridor
          hwyHelpApi
            .listProviders()
            .then((all) => {
              if (cancelled) return;
              const list = Array.isArray(all) ? all : all?.providers || [];
              setNearbyMechanics(list.filter((p) => p.type === "MECHANIC"));
              setNearbyTrucks(list.filter((p) => ["TOW_TRUCK", "ROADSIDE_TECH"].includes(p.type)));
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pickup.lat, pickup.lng, searchRadiusKm]);

  // Restore SOS from URL (?sos=SOS-XXXX) or localStorage
  const loadSosFullState = async (sosCode, desiredStep = null) => {
    if (!sosCode) return;
    try {
      const detail = await hwyHelpApi.getSosDetail(sosCode);
      const sosObj = detail?.sos;
      if (!sosObj) return;
      setActiveSos(sosObj);
      prevStatusRef.current = sosObj.status;
      try {
        localStorage.setItem("hwy_active_sos", sosObj.sosCode);
      } catch {
        // ignore
      }

      const bidRes = await hwyHelpApi.listBidsBySos(sosObj.sosCode).catch(() => null);
      if (bidRes) {
        setBids(bidRes.bids || []);
        setMarketSummary(bidRes.marketSummary || null);
        prevBidCountRef.current = (bidRes.bids || []).length;
      }

      if (sosObj.paymentStatus === "PAID") {
        const payRes = await hwyHelpApi.getPaymentBySos(sosObj.sosCode).catch(() => null);
        setPaymentReceipt(payRes?.payment || null);
      } else {
        setPaymentReceipt(null);
      }

      if (desiredStep !== null) {
        setActiveStep(desiredStep);
      } else if (sosObj.paymentStatus === "PAID") {
        setActiveStep(3);
      } else if (sosObj.status !== "OPEN_FOR_BIDS") {
        setActiveStep(2);
      } else {
        setActiveStep(1);
      }
    } catch {
      // ignore stale code
    }
  };

  useEffect(() => {
    const code = initialParams.sos || localStorage.getItem("hwy_active_sos") || "";
    if (code && viewMode === "motorist") {
      loadSosFullState(code);
    }
  }, []);

  // Live polling every 3s whenever motorist has an active SOS (detects new bids, vendor agreeing to counter-offer -> auto-jump to Step 3, and live GPS updates!)
  useEffect(() => {
    if (viewMode !== "motorist" || !activeSos?.sosCode) return;
    const sosCode = activeSos.sosCode;

    const poll = async () => {
      try {
        const detail = await hwyHelpApi.getSosDetail(sosCode);
        const latest = detail?.sos;
        if (!latest) return;

        // Detect transition OPEN_FOR_BIDS -> EN_ROUTE_TO_PICKUP (e.g., vendor agreed to motorist's $85 counter!)
        if (prevStatusRef.current === "OPEN_FOR_BIDS" && latest.status !== "OPEN_FOR_BIDS") {
          playAlertChime("success");
          showNotice(
            "green",
            `🎉 DEAL DONE! ${latest.lockedBid?.providerName} agreed at ${formatShortMoney(
              latest.lockedBid?.bidPrice
            )} CAD and is approaching you right now!`
          );
          setActiveStep(2);
        }
        prevStatusRef.current = latest.status;
        setActiveSos(latest);

        if (latest.status === "OPEN_FOR_BIDS") {
          const bidRes = await hwyHelpApi.listBidsBySos(sosCode);
          const nextBids = bidRes?.bids || [];
          if (nextBids.length > prevBidCountRef.current) {
            playAlertChime("info");
          }
          prevBidCountRef.current = nextBids.length;
          setBids(nextBids);
          setMarketSummary(bidRes?.marketSummary || null);
        } else if (latest.paymentStatus === "PAID" && !paymentReceipt) {
          const payRes = await hwyHelpApi.getPaymentBySos(sosCode).catch(() => null);
          if (payRes?.payment) setPaymentReceipt(payRes.payment);
        }
      } catch {
        // silent poll retry
      }
    };

    const id = setInterval(poll, 3000);
    return () => clearInterval(id);
  }, [viewMode, activeSos?.sosCode, paymentReceipt]);

  // Step 1 submit handler
  const handleCreateSos = async (payload) => {
    setSubmittingSos(true);
    try {
      const res = await hwyHelpApi.createSos(payload);
      const created = res?.sos;
      setActiveSos(created);
      prevStatusRef.current = created.status;
      setBids([]);
      setMarketSummary(null);
      setPaymentReceipt(null);
      prevBidCountRef.current = 0;
      try {
        localStorage.setItem("hwy_active_sos", created.sosCode);
      } catch {
        // ignore
      }
      playAlertChime("success");
      showNotice(
        "teal",
        `SOS ${created.sosCode} is LIVE! Alerted ${res.notifiedTowCount || "nearby"} tow companies. Watch prices arrive below!`
      );
      setActiveStep(1);
    } finally {
      setSubmittingSos(false);
    }
  };

  // Step 2 handlers
  const handleRefreshBids = async () => {
    if (!activeSos?.sosCode) return;
    setLoadingBids(true);
    try {
      const res = await hwyHelpApi.listBidsBySos(activeSos.sosCode);
      setBids(res.bids || []);
      setMarketSummary(res.marketSummary || null);
    } finally {
      setLoadingBids(false);
    }
  };

  const handleRequestNearbyOffers = async () => {
    if (!activeSos?.sosCode) return;
    const res = await hwyHelpApi.requestNearbyOffers(activeSos.sosCode);
    setBids(res.bids || []);
    setMarketSummary(res.marketSummary || null);
    playAlertChime("info");
    showNotice("blue", `Received ${res.bids?.length || 0} competing tow truck offers! Tap "Offer My Price" to negotiate!`);
  };

  const handleProposeCounter = async (bidCode, payload) => {
    const res = await hwyHelpApi.proposeCounter(bidCode, payload);
    showNotice("orange", res.message || "Counter-offer sent!");
    await handleRefreshBids();
  };

  const handleRespondVendorCounter = async (bidCode, payload) => {
    const res = await hwyHelpApi.respondCounter(bidCode, payload);
    if (res?.sos) {
      setActiveSos(res.sos);
      prevStatusRef.current = res.sos.status;
      playAlertChime("success");
      showNotice("green", res.message || "Deal Done! Live tracking started!");
      setActiveStep(2);
    } else {
      await handleRefreshBids();
    }
  };

  const handleCommitBid = async (bidCode) => {
    const res = await hwyHelpApi.commitBid(bidCode);
    if (res?.sos) {
      setActiveSos(res.sos);
      prevStatusRef.current = res.sos.status;
      playAlertChime("success");
      showNotice("green", res.message || "Deal Locked! Your tow truck is on the way!");
      setActiveStep(2);
    }
  };

  // Step 3 handlers
  const handleStepTracking = async () => {
    if (!activeSos?.sosCode) return;
    const res = await hwyHelpApi.stepTracking(activeSos.sosCode, 0.34);
    if (res?.sos) setActiveSos(res.sos);
    else await loadSosFullState(activeSos.sosCode, 2);
  };

  const handleMarkCompleted = async () => {
    if (!activeSos?.sosCode) return;
    const res = await hwyHelpApi.completeSos(activeSos.sosCode);
    if (res?.sos) {
      setActiveSos(res.sos);
      playAlertChime("success");
      showNotice("green", "Car safely dropped off! Proceed to Step 4 for your official receipt.");
    }
  };

  // Step 4 handlers
  const handleCheckout = async (payload) => {
    const res = await hwyHelpApi.checkoutPayment(payload);
    if (res?.payment) {
      setPaymentReceipt(res.payment);
      playAlertChime("success");
      showNotice("green", `Payment successful! Official Receipt #${res.payment.paymentCode} is ready.`);
      const updated = await hwyHelpApi.getSosDetail(payload.sosCode).catch(() => null);
      if (updated?.sos) setActiveSos(updated.sos);
    }
  };

  const handleSubmitReview = async (payload) => {
    await hwyHelpApi.createReview(payload);
    showNotice("teal", "Thank you! Your review has been saved.");
    const updated = await hwyHelpApi.getSosDetail(payload.sosCode).catch(() => null);
    if (updated?.sos) setActiveSos(updated.sos);
  };

  const handleStartNewRescue = () => {
    setActiveSos(null);
    setBids([]);
    setMarketSummary(null);
    setPaymentReceipt(null);
    prevStatusRef.current = null;
    prevBidCountRef.current = 0;
    try {
      localStorage.removeItem("hwy_active_sos");
    } catch {
      // ignore
    }
    setViewMode("motorist");
    setActiveStep(0);
  };

  const canOpenStep2 = Boolean(activeSos);
  const canOpenStep3 = Boolean(activeSos?.lockedBid);
  const canOpenStep4 = Boolean(activeSos?.lockedBid);

  return (
    <Box
      mih="100vh"
      pb={60}
      style={{
        background: "linear-gradient(180deg, #f1f5f9 0%, #f8fafc 40%, #ffffff 100%)",
      }}
    >
      {/* Top Sticky Navigation Bar */}
      <Paper
        withBorder
        radius={0}
        py="sm"
        px="md"
        className="hwy-no-print"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 100,
          background: "rgba(255,255,255,0.96)",
          backdropFilter: "blur(10px)",
          borderTop: 0,
          borderLeft: 0,
          borderRight: 0,
        }}
      >
        <Container size="xl" px={0}>
          <Group justify="space-between" align="center" wrap="wrap" gap="sm">
            <Group gap="sm" style={{ cursor: "pointer" }} onClick={() => setViewMode("motorist")}>
              <ThemeIcon
                size={42}
                radius="xl"
                variant="gradient"
                gradient={{ from: "blue", to: "teal", deg: 120 }}
              >
                <IconTruck size={24} />
              </ThemeIcon>
              <div>
                <Group gap={6}>
                  <Title order={4} lh={1}>
                    HwyRescue
                  </Title>
                  <Badge size="xs" color="teal" variant="light">
                    LIVE BID & NEGOTIATE
                  </Badge>
                </Group>
                <Text size="xs" c="dimmed">
                  Simple 4-Step Roadside Help — Fair Prices, Live Truck Tracking & Receipts
                </Text>
              </div>
            </Group>

            {/* Crystal-Clear Role & History Switcher */}
            <Group gap="xs" wrap="wrap">
              <SegmentedControl
                radius="xl"
                size="sm"
                color="blue"
                value={viewMode}
                onChange={(val) => setViewMode(val)}
                data={[
                  { label: "🚗 I Need Help", value: "motorist" },
                  { label: "🚛 Tow Vendor Portal", value: "tow" },
                  { label: "📜 My History", value: "history" },
                ]}
              />
              {viewMode === "motorist" && activeSos && (
                <Button
                  size="xs"
                  radius="xl"
                  variant="light"
                  color="gray"
                  leftSection={<IconPlus size={14} />}
                  onClick={handleStartNewRescue}
                >
                  New SOS
                </Button>
              )}
            </Group>
          </Group>
        </Container>
      </Paper>

      <Container size="xl" pt="lg">
        {bannerNotice && (
          <Alert
            color={bannerNotice.color}
            radius="xl"
            mb="md"
            withCloseButton
            onClose={() => setBannerNotice(null)}
            className="hwy-no-print"
          >
            <Text fw={700} size="sm">
              {bannerNotice.msg}
            </Text>
          </Alert>
        )}

        {/* VIEW 1: MOTORIST 4-STEP EASY WIZARD */}
        {viewMode === "motorist" && (
          <Stack gap="lg">
            {/* Super Clear 4-Step Mantine Stepper */}
            <Paper withBorder radius="xl" p="md" shadow="xs" className="hwy-no-print" bg="white">
              <Stepper
                active={activeStep}
                onStepClick={(idx) => {
                  if (idx === 0) setActiveStep(0);
                  if (idx === 1 && canOpenStep2) setActiveStep(1);
                  if (idx === 2 && canOpenStep3) setActiveStep(2);
                  if (idx === 3 && canOpenStep4) setActiveStep(3);
                }}
                color="teal"
                size="sm"
                radius="xl"
                allowNextStepsSelect={false}
              >
                <Stepper.Step
                  icon={<IconMapPin size={16} />}
                  label="Step 1: Ask for Help"
                  description="GPS, car & shop"
                />
                <Stepper.Step
                  icon={<IconHeartHandshake size={16} />}
                  label="Step 2: Bids & Negotiate"
                  description={bids.length ? `${bids.length} live bids` : "Offer your price"}
                  allowStepSelect={canOpenStep2}
                />
                <Stepper.Step
                  icon={<IconTruck size={16} />}
                  label="Step 3: Who's Coming"
                  description={
                    activeSos?.lockedBid
                      ? `${activeSos.lockedBid.driverName} live!`
                      : "Live truck map"
                  }
                  allowStepSelect={canOpenStep3}
                />
                <Stepper.Step
                  icon={<IconCreditCard size={16} />}
                  label="Step 4: Pay & Receipt"
                  description={paymentReceipt ? "Paid & Ready!" : "Checkout & rate"}
                  allowStepSelect={canOpenStep4}
                />
              </Stepper>
            </Paper>

            {activeStep === 0 && (
              <Step1RequestHelp
                pickup={pickup}
                setPickup={setPickup}
                dropoff={dropoff}
                setDropoff={setDropoff}
                searchRadiusKm={searchRadiusKm}
                setSearchRadiusKm={setSearchRadiusKm}
                nearbyMechanics={nearbyMechanics}
                nearbyTrucks={nearbyTrucks}
                gpsStatus={gpsStatus}
                onUseLiveGps={handleUseLiveGps}
                onSubmitSos={handleCreateSos}
                submitting={submittingSos}
              />
            )}

            {activeStep === 1 && activeSos && (
              <Step2BidsAndNegotiate
                sos={activeSos}
                bids={bids}
                marketSummary={marketSummary}
                loadingBids={loadingBids}
                onRefreshBids={handleRefreshBids}
                onRequestNearbyOffers={handleRequestNearbyOffers}
                onCommitBid={handleCommitBid}
                onProposeCounter={handleProposeCounter}
                onRespondVendorCounter={handleRespondVendorCounter}
                onOpenTowPortal={() => setViewMode("tow")}
              />
            )}

            {activeStep === 2 && activeSos && (
              <Step3LiveTracking
                sos={activeSos}
                onStepTracking={handleStepTracking}
                onMarkCompleted={handleMarkCompleted}
                onGoToPayment={() => setActiveStep(3)}
                onOpenTowPortal={() => setViewMode("tow")}
              />
            )}

            {activeStep === 3 && activeSos && (
              <Step4PaymentAndReceipt
                sos={activeSos}
                payment={paymentReceipt}
                onCheckout={handleCheckout}
                onSubmitReview={handleSubmitReview}
                onGoToHistory={() => setViewMode("history")}
                onStartNewRescue={handleStartNewRescue}
              />
            )}
          </Stack>
        )}

        {/* VIEW 2: TOW TRUCK VENDOR PORTAL (?mode=tow) */}
        {viewMode === "tow" && (
          <TowVendorPortal
            initialProviderCode={vendorProviderCode}
            highlightSosCode={activeSos?.sosCode || initialParams.sos}
            onSwitchToMotorist={(sosCode) => {
              setViewMode("motorist");
              if (sosCode) loadSosFullState(sosCode);
            }}
          />
        )}

        {/* VIEW 3: RESCUE HISTORY & ACHIEVEMENTS */}
        {viewMode === "history" && (
          <RescueHistoryView
            onOpenRescue={(sosCode, targetStep) => {
              setViewMode("motorist");
              loadSosFullState(sosCode, targetStep);
            }}
            onStartNewRescue={handleStartNewRescue}
          />
        )}
      </Container>
    </Box>
  );
}

export default HwyHelpApp;
