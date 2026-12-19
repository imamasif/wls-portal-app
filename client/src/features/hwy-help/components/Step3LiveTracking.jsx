import React, { useEffect, useState } from "react";
import {
  Alert,
  Avatar,
  Badge,
  Box,
  Button,
  Card,
  Divider,
  Grid,
  Group,
  Paper,
  Progress,
  RingProgress,
  SimpleGrid,
  Stack,
  Text,
  ThemeIcon,
  Timeline,
  Title,
} from "@mantine/core";
import {
  IconCheck,
  IconClock,
  IconCreditCard,
  IconExternalLink,
  IconMapPin,
  IconNavigation,
  IconPhone,
  IconPlayerTrackNext,
  IconReceipt,
  IconTruck,
} from "@tabler/icons-react";
import { formatShortMoney, statusMeta } from "../constants";
import { LiveRescueMap } from "./LiveRescueMap";

function computeRemainingSeconds(estimatedArrivalAt, fallbackEtaMinutes) {
  if (estimatedArrivalAt) {
    const diff = Math.round((new Date(estimatedArrivalAt).getTime() - Date.now()) / 1000);
    if (diff > 0) return diff;
  }
  return Math.max(0, Math.round(Number(fallbackEtaMinutes || 0) * 60));
}

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function Step3LiveTracking({
  sos,
  onStepTracking,
  onMarkCompleted,
  onGoToPayment,
  onOpenTowPortal,
}) {
  const locked = sos?.lockedBid;
  const tracking = sos?.liveTracking || {};
  const phase = tracking.phase || sos?.status || "EN_ROUTE_TO_PICKUP";
  const isCompleted = sos?.status === "COMPLETED" || phase === "COMPLETED";
  const isArrived = sos?.status === "ARRIVED_AT_VEHICLE" || phase === "ARRIVED_AT_VEHICLE";
  const isTowing = sos?.status === "TOWING_TO_DROPOFF" || phase === "TOWING_TO_DROPOFF";

  const [countdownSec, setCountdownSec] = useState(() =>
    computeRemainingSeconds(tracking.estimatedArrivalAt, tracking.etaMinutes ?? locked?.etaMinutes)
  );
  const [stepping, setStepping] = useState(false);
  const [completing, setCompleting] = useState(false);

  useEffect(() => {
    setCountdownSec(
      computeRemainingSeconds(tracking.estimatedArrivalAt, tracking.etaMinutes ?? locked?.etaMinutes)
    );
  }, [tracking.estimatedArrivalAt, tracking.etaMinutes, locked?.etaMinutes]);

  useEffect(() => {
    if (isCompleted || isArrived) return;
    const id = setInterval(() => {
      setCountdownSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [isCompleted, isArrived]);

  if (!locked) {
    return (
      <Alert color="blue" radius="xl" title="No Tow Truck Locked Yet">
        Pick or negotiate a bid in Step 2 first — as soon as your deal is locked, you will see your approaching tow driver right here!
      </Alert>
    );
  }

  const savings = Number(locked.negotiatedSavings || 0);
  const progressPct = isCompleted
    ? 100
    : Math.min(100, Math.max(8, Number(tracking.progressPct || 10)));
  const activeTimelineIndex = isCompleted ? 4 : isTowing ? 3 : isArrived ? 2 : 1;

  const towMapPin =
    typeof tracking.towLat === "number" && typeof tracking.towLng === "number"
      ? {
          lat: tracking.towLat,
          lng: tracking.towLng,
          label: `${locked.driverName} (${locked.providerName})`,
          etaMinutes: tracking.etaMinutes ?? 0,
          distanceRemainingKm: tracking.distanceRemainingKm ?? 0,
          phase,
        }
      : null;

  const handleStep = async () => {
    setStepping(true);
    try {
      await onStepTracking();
    } finally {
      setStepping(false);
    }
  };

  const handleComplete = async () => {
    setCompleting(true);
    try {
      await onMarkCompleted();
    } finally {
      setCompleting(false);
    }
  };

  const meta = statusMeta(sos.status);

  return (
    <Stack gap="lg">
      {/* HERO BANNER: UNMISTAKABLE "WHO IS APPROACHING YOU RIGHT NOW" CARD */}
      <Paper
        radius="xl"
        p={{ base: "md", sm: "xl" }}
        shadow="md"
        style={{
          background: isCompleted
            ? "linear-gradient(135deg, #2b8a3e 0%, #0ca678 100%)"
            : "linear-gradient(135deg, #0b7285 0%, #0ca678 60%, #2b8a3e 100%)",
          color: "white",
        }}
      >
        <Grid align="center" gutter="lg">
          <Grid.Col span={{ base: 12, md: 7 }}>
            <Group gap="xs" mb="xs" wrap="wrap">
              <Badge color="white" variant="white" c="teal.9" size="lg">
                {meta.emoji} {isCompleted ? "RESCUE COMPLETE!" : "APPROACHING YOU LIVE"}
              </Badge>
              {locked.driverAcknowledged && (
                <Badge color="lime" variant="filled" c="dark" size="md">
                  ✓ Driver Confirmed On The Way
                </Badge>
              )}
              {savings > 0 && (
                <Badge color="yellow" variant="filled" c="dark" size="md">
                  🎉 Negotiated & Saved {formatShortMoney(savings)}!
                </Badge>
              )}
            </Group>

            <Group gap="md" align="center" wrap="nowrap" mt="xs">
              <Avatar size={68} radius="xl" color="white" variant="filled">
                <Text fz={30}>🚛</Text>
              </Avatar>
              <div>
                <Text size="xs" tt="uppercase" fw={700} style={{ opacity: 0.85 }}>
                  Your Assigned Rescue Driver
                </Text>
                <Title order={2} c="white" lh={1.15}>
                  {locked.driverName}
                </Title>
                <Text size="md" fw={600} c="teal.0">
                  {locked.providerName}
                </Text>
                <Group gap="xs" mt={4} wrap="wrap">
                  <Badge color="dark" variant="filled" style={{ background: "rgba(0,0,0,0.28)" }}>
                    🚛 {locked.truckType || "Flatbed Tow Truck"}
                  </Badge>
                  {locked.truckPlate && (
                    <Badge color="dark" variant="filled" style={{ background: "rgba(0,0,0,0.28)" }}>
                      🪪 Plate: {locked.truckPlate}
                    </Badge>
                  )}
                  <Badge color="yellow" variant="filled" c="dark">
                    💵 Locked Deal: {formatShortMoney(locked.bidPrice)} CAD
                  </Badge>
                </Group>
              </div>
            </Group>
          </Grid.Col>

          {/* Right: Live Countdown Clock & Quick Actions */}
          <Grid.Col span={{ base: 12, md: 5 }}>
            <Paper
              radius="xl"
              p="md"
              style={{
                background: "rgba(255,255,255,0.16)",
                backdropFilter: "blur(8px)",
                border: "1px solid rgba(255,255,255,0.3)",
              }}
            >
              <Group justify="space-between" align="center" wrap="nowrap">
                <div>
                  <Text size="xs" tt="uppercase" fw={700} c="teal.0">
                    {isCompleted
                      ? "Car Safely Delivered"
                      : isArrived
                        ? "Driver Is Right Outside!"
                        : isTowing
                          ? "ETA to Repair Shop"
                          : "Arriving At Your Car In"}
                  </Text>
                  <Text fz={42} fw={900} lh={1.05} c="white" ff="monospace">
                    {isCompleted ? "DONE" : isArrived ? "HERE!" : formatClock(countdownSec)}
                  </Text>
                  <Text size="xs" c="teal.0" mt={4}>
                    {isCompleted
                      ? "Ready for Payment & Receipt"
                      : isArrived
                        ? "Look for flashing amber lights!"
                        : `${Number(tracking.distanceRemainingKm || 0).toFixed(1)} km away • ~${
                            tracking.estimatedArrivalClock || `${tracking.etaMinutes || 0} min`
                          }`}
                  </Text>
                </div>

                <RingProgress
                  size={84}
                  thickness={8}
                  roundCaps
                  sections={[{ value: progressPct, color: "lime" }]}
                  label={
                    <Text c="white" fw={800} ta="center" size="sm">
                      {progressPct}%
                    </Text>
                  }
                />
              </Group>

              <Group gap="xs" mt="md" grow>
                <Button
                  component="a"
                  href={`tel:${locked.driverPhone}`}
                  color="white"
                  variant="white"
                  c="teal.9"
                  radius="xl"
                  leftSection={<IconPhone size={16} />}
                >
                  Call {locked.driverPhone}
                </Button>
                {sos.routeMapsUrl && (
                  <Button
                    component="a"
                    href={sos.routeMapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    variant="light"
                    color="white"
                    radius="xl"
                    leftSection={<IconNavigation size={16} />}
                    style={{ background: "rgba(255,255,255,0.2)", color: "#fff" }}
                  >
                    Maps
                  </Button>
                )}
              </Group>
            </Paper>
          </Grid.Col>
        </Grid>
      </Paper>

      {/* LIVE MOVING MAP + STEP-BY-STEP JOURNEY TIMELINE */}
      <Grid gutter="lg">
        <Grid.Col span={{ base: 12, lg: 7 }}>
          <Card withBorder radius="xl" p="md" shadow="sm">
            <Group justify="space-between" mb="sm" wrap="wrap">
              <Group gap="xs">
                <ThemeIcon color="teal" radius="xl" variant="light">
                  <IconTruck size={18} />
                </ThemeIcon>
                <div>
                  <Text fw={800} size="md">
                    Live Approaching Map — Watch Your Tow Truck Move!
                  </Text>
                  <Text size="xs" c="dimmed">
                    Updates automatically every 3 seconds from {locked.driverName}'s GPS
                  </Text>
                </div>
              </Group>
              <Badge color="teal" variant="dot" size="md">
                {tracking.speedKmh || 0} km/h
              </Badge>
            </Group>

            <LiveRescueMap
              pickup={sos.pickup}
              dropoff={sos.dropoff}
              towTruck={towMapPin}
              height={340}
            />

            <Box mt="md">
              <Group justify="space-between" mb={4}>
                <Text size="xs" fw={700} c="dimmed">
                  {isTowing
                    ? `Towing to: ${sos.dropoff?.mechanicName || sos.dropoff?.address}`
                    : isArrived
                      ? "Driver Arrived — Loading Your Car"
                      : isCompleted
                        ? "Dropped Off Safely!"
                        : `Approaching Your Car: ${sos.pickup?.address}`}
                </Text>
                <Text size="xs" fw={800} c="teal.8">
                  {progressPct}%
                </Text>
              </Group>
              <Progress value={progressPct} size="lg" radius="xl" color="teal" animated={!isCompleted} />
            </Box>

            {/* Interactive Controls so user can test/advance live approach or jump to Tow Portal */}
            <Group justify="space-between" mt="md" wrap="wrap" gap="xs">
              <Group gap="xs">
                {!isCompleted && (
                  <Button
                    size="sm"
                    radius="xl"
                    variant="light"
                    color="teal"
                    leftSection={<IconPlayerTrackNext size={16} />}
                    loading={stepping}
                    onClick={handleStep}
                  >
                    Simulate Truck Moving Closer
                  </Button>
                )}
                <Button
                  size="sm"
                  radius="xl"
                  variant="subtle"
                  color="blue"
                  rightSection={<IconExternalLink size={14} />}
                  onClick={onOpenTowPortal}
                >
                  Open Driver Portal
                </Button>
              </Group>

              {!isCompleted && (
                <Button
                  size="sm"
                  radius="xl"
                  variant="light"
                  color="green"
                  leftSection={<IconCheck size={16} />}
                  loading={completing}
                  onClick={handleComplete}
                >
                  Mark Safely Dropped Off
                </Button>
              )}
            </Group>
          </Card>
        </Grid.Col>

        {/* Right: Clear 5-Stage Progress Timeline & Payment CTA */}
        <Grid.Col span={{ base: 12, lg: 5 }}>
          <Stack gap="md">
            <Card withBorder radius="xl" p="lg" shadow="sm">
              <Title order={4} mb="md">
                🚦 Rescue Progress Checklist
              </Title>
              <Timeline active={activeTimelineIndex} bulletSize={28} lineWidth={3} color="teal">
                <Timeline.Item bullet={<IconCheck size={14} />} title="Deal Locked!">
                  <Text size="xs" c="dimmed">
                    Locked with {locked.providerName} at <b>{formatShortMoney(locked.bidPrice)} CAD</b>
                    {savings > 0 ? ` (saved ${formatShortMoney(savings)}!)` : ""}.
                  </Text>
                </Timeline.Item>
                <Timeline.Item bullet={<IconTruck size={14} />} title="Tow Truck Approaching You">
                  <Text size="xs" c="dimmed">
                    {locked.driverName} is heading to {sos.pickup?.address}.
                  </Text>
                </Timeline.Item>
                <Timeline.Item bullet={<IconMapPin size={14} />} title="Arrived at Your Car">
                  <Text size="xs" c="dimmed">
                    Driver meets you, checks your {sos.vehicle?.color} {sos.vehicle?.make}, and loads it safely.
                  </Text>
                </Timeline.Item>
                <Timeline.Item bullet={<IconNavigation size={14} />} title="Towing to Destination">
                  <Text size="xs" c="dimmed">
                    Driving {sos.towDistanceKm} km to {sos.dropoff?.mechanicName || sos.dropoff?.address}.
                  </Text>
                </Timeline.Item>
                <Timeline.Item bullet={<IconReceipt size={14} />} title="Dropped Off & Receipt Ready!">
                  <Text size="xs" c="dimmed">
                    Complete payment and save/print your official receipt.
                  </Text>
                </Timeline.Item>
              </Timeline>
            </Card>

            {/* Big Next-Step Payment Card */}
            <Card
              withBorder
              radius="xl"
              p="lg"
              style={{
                background: sos.paymentStatus === "PAID" ? "#ebfbee" : "#f8f9fa",
                borderColor: sos.paymentStatus === "PAID" ? "#2b8a3e" : "#228be6",
                borderWidth: 2,
              }}
            >
              <Title order={4} mb={4}>
                {sos.paymentStatus === "PAID"
                  ? "✅ Payment Complete — View Receipt!"
                  : "💳 Ready to Pay & Get Official Receipt?"}
              </Title>
              <Text size="sm" c="dimmed" mb="md">
                {sos.paymentStatus === "PAID"
                  ? "Your official receipt is ready to view, print, or submit to CAA/AAA!"
                  : `Agreed tow price: ${formatShortMoney(locked.bidPrice)} CAD. Pay anytime by Card, Apple/Google Pay, e-Transfer, Cash, or CAA Claim!`}
              </Text>
              <Button
                size="lg"
                radius="xl"
                fullWidth
                color={sos.paymentStatus === "PAID" ? "green" : "blue"}
                leftSection={
                  sos.paymentStatus === "PAID" ? <IconReceipt size={20} /> : <IconCreditCard size={20} />
                }
                onClick={onGoToPayment}
              >
                {sos.paymentStatus === "PAID"
                  ? "Open Official Receipt & Rate Driver →"
                  : "Go to Step 4: Pay & Get Receipt →"}
              </Button>
            </Card>
          </Stack>
        </Grid.Col>
      </Grid>
    </Stack>
  );
}
