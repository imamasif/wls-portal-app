import React, { useState } from "react";
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Chip,
  Divider,
  Group,
  Modal,
  NumberInput,
  Paper,
  SimpleGrid,
  Slider,
  Stack,
  Text,
  TextInput,
  ThemeIcon,
  Timeline,
  Title,
} from "@mantine/core";
import {
  IconBolt,
  IconCheck,
  IconClock,
  IconCurrencyDollar,
  IconExternalLink,
  IconHeartHandshake,
  IconMessageCircle,
  IconRefresh,
  IconSparkles,
  IconStar,
  IconTruck,
} from "@tabler/icons-react";
import { formatShortMoney } from "../constants";

const QUICK_NOTES = [
  "I'm ready right now! Can you do this price?",
  "Quick easy pickup on paved shoulder!",
  "If you agree, deal is done immediately!",
];

export function Step2BidsAndNegotiate({
  sos,
  bids,
  marketSummary,
  loadingBids,
  onRefreshBids,
  onRequestNearbyOffers,
  onCommitBid,
  onProposeCounter,
  onRespondVendorCounter,
  onOpenTowPortal,
}) {
  const [negotiateBid, setNegotiateBid] = useState(null);
  const [offerAmount, setOfferAmount] = useState(85);
  const [offerNote, setOfferNote] = useState("");
  const [busyBidCode, setBusyBidCode] = useState(null);
  const [requestingOffers, setRequestingOffers] = useState(false);

  const openNegotiateModal = (bid) => {
    const suggested = Math.max(25, Math.round(bid.bidPrice * 0.85));
    setOfferAmount(suggested);
    setOfferNote("");
    setNegotiateBid(bid);
  };

  const handleSendCounter = async () => {
    if (!negotiateBid) return;
    setBusyBidCode(negotiateBid.bidCode);
    try {
      await onProposeCounter(negotiateBid.bidCode, {
        actor: "MOTORIST",
        proposedPrice: Number(offerAmount),
        note: offerNote.trim() || `Can you do ${formatShortMoney(offerAmount)}? Deal is done if you agree!`,
      });
      setNegotiateBid(null);
    } finally {
      setBusyBidCode(null);
    }
  };

  const handleAcceptNow = async (bid) => {
    setBusyBidCode(bid.bidCode);
    try {
      if (bid.negotiationStatus === "COUNTER_BY_VENDOR") {
        await onRespondVendorCounter(bid.bidCode, { actor: "MOTORIST", decision: "ACCEPT" });
      } else {
        await onCommitBid(bid.bidCode);
      }
    } finally {
      setBusyBidCode(null);
    }
  };

  const handleRequestDemoOffers = async () => {
    setRequestingOffers(true);
    try {
      await onRequestNearbyOffers();
    } finally {
      setRequestingOffers(false);
    }
  };

  const lowestBid = marketSummary?.lowestBid;
  const averageBid = marketSummary?.averageBid;
  const highestBid = marketSummary?.highestBid;

  return (
    <Stack gap="lg">
      {/* Friendly Banner explaining how easy negotiation works */}
      <Paper
        radius="xl"
        p="lg"
        style={{
          background: "linear-gradient(135deg, #1971c2 0%, #1c7ed6 55%, #0ca678 100%)",
          color: "white",
        }}
      >
        <Group justify="space-between" align="center" wrap="wrap" gap="md">
          <div>
            <Group gap="xs" mb={4}>
              <Badge color="white" variant="white" c="blue.8" size="md">
                SOS #{sos?.sosCode}
              </Badge>
              <Badge color="yellow" variant="filled" c="dark" size="md">
                {bids.length} {bids.length === 1 ? "Offer" : "Offers"} Live
              </Badge>
            </Group>
            <Title order={3} c="white">
              Step 2: Pick a Tow Truck OR Negotiate Your Price!
            </Title>
            <Text size="sm" c="blue.0" mt={4}>
              Example: If a tow truck asks <b>$100</b>, tap <b>"Offer My Price"</b> and say <b>$85</b>. If they agree, <b>deal is DONE</b> and they drive straight to you!
            </Text>
          </div>

          <Group gap="xs">
            <Button
              variant="white"
              color="dark"
              radius="xl"
              leftSection={<IconTruck size={18} />}
              rightSection={<IconExternalLink size={15} />}
              onClick={onOpenTowPortal}
            >
              Open Tow Vendor Portal
            </Button>
            <Button
              variant="light"
              color="white"
              radius="xl"
              leftSection={<IconRefresh size={16} />}
              loading={loadingBids}
              onClick={onRefreshBids}
              style={{ background: "rgba(255,255,255,0.18)", color: "#fff" }}
            >
              Refresh
            </Button>
          </Group>
        </Group>
      </Paper>

      {/* Market Competition Bar */}
      {bids.length > 0 && (
        <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
          <Paper withBorder radius="lg" p="sm" bg="teal.0">
            <Text size="xs" fw={700} c="teal.9" tt="uppercase">
              🏆 Lowest Price
            </Text>
            <Text fz={24} fw={800} c="teal.8">
              {lowestBid != null ? formatShortMoney(lowestBid) : "—"}
            </Text>
          </Paper>
          <Paper withBorder radius="lg" p="sm" bg="blue.0">
            <Text size="xs" fw={700} c="blue.9" tt="uppercase">
              📊 Average Price
            </Text>
            <Text fz={24} fw={800} c="blue.8">
              {averageBid != null ? formatShortMoney(averageBid) : "—"}
            </Text>
          </Paper>
          <Paper withBorder radius="lg" p="sm" bg="gray.0">
            <Text size="xs" fw={700} c="gray.7" tt="uppercase">
              📈 Highest Bid
            </Text>
            <Text fz={24} fw={800} c="dark">
              {highestBid != null ? formatShortMoney(highestBid) : "—"}
            </Text>
          </Paper>
          <Paper withBorder radius="lg" p="sm" bg="grape.0">
            <Text size="xs" fw={700} c="grape.9" tt="uppercase">
              ⚡ Fastest Arrival
            </Text>
            <Text fz={24} fw={800} c="grape.8">
              {marketSummary?.fastestEta != null ? `${marketSummary.fastestEta} min` : "—"}
            </Text>
          </Paper>
        </SimpleGrid>
      )}

      {/* Empty State — Waiting for real Tow Vendors OR get instant nearby offers */}
      {bids.length === 0 ? (
        <Card withBorder radius="xl" p="xl" ta="center" shadow="sm">
          <ThemeIcon size={64} radius="xl" color="blue" variant="light" mx="auto" mb="md">
            <IconTruck size={34} />
          </ThemeIcon>
          <Title order={3} mb="xs">
            Your Help Call Is Live! Waiting For Tow Truck Prices...
          </Title>
          <Text size="md" c="dimmed" maw={560} mx="auto" mb="lg">
            Nearby tow companies just received your alert for your{" "}
            <b>
              {sos?.vehicle?.year} {sos?.vehicle?.color} {sos?.vehicle?.make} {sos?.vehicle?.model}
            </b>
            . This page updates automatically every 3 seconds when a vendor bids!
          </Text>

          <Group justify="center" gap="md" wrap="wrap">
            <Button
              size="lg"
              radius="xl"
              color="teal"
              leftSection={<IconTruck size={20} />}
              onClick={onOpenTowPortal}
            >
              Switch to Tow Vendor Portal (Place Real Bid)
            </Button>
            <Button
              size="lg"
              radius="xl"
              variant="light"
              color="blue"
              leftSection={<IconSparkles size={20} />}
              loading={requestingOffers}
              onClick={handleRequestDemoOffers}
            >
              Invite Nearby Trucks to Send Quotes Now
            </Button>
          </Group>
        </Card>
      ) : (
        <Stack gap="md">
          {bids.map((bid) => {
            const isLowest = lowestBid != null && bid.bidPrice === lowestBid;
            const waitingForVendor = bid.negotiationStatus === "COUNTER_BY_MOTORIST";
            const vendorCountered = bid.negotiationStatus === "COUNTER_BY_VENDOR";
            const declined = bid.negotiationStatus === "DECLINED";
            const savedSoFar = Number(bid.negotiatedSavings || 0);

            return (
              <Card
                key={bid.bidCode}
                withBorder
                radius="xl"
                p="lg"
                shadow="sm"
                style={{
                  borderWidth: vendorCountered || waitingForVendor || isLowest ? 2 : 1,
                  borderColor: vendorCountered
                    ? "#12b886"
                    : waitingForVendor
                      ? "#f59f00"
                      : isLowest
                        ? "#228be6"
                        : "#dee2e6",
                  background: vendorCountered
                    ? "#f3fcf8"
                    : waitingForVendor
                      ? "#fffbeb"
                      : "#ffffff",
                }}
              >
                <Group justify="space-between" align="flex-start" wrap="wrap" gap="md">
                  {/* Left: Tow Truck & Driver Info */}
                  <Stack gap={6} style={{ flex: 1, minWidth: 250 }}>
                    <Group gap="xs" wrap="wrap">
                      <Title order={4}>{bid.providerName}</Title>
                      {isLowest && (
                        <Badge color="teal" variant="filled" size="sm">
                          🏆 Best Price
                        </Badge>
                      )}
                      {savedSoFar > 0 && (
                        <Badge color="green" variant="light" size="sm">
                          💰 Saved {formatShortMoney(savedSoFar)}!
                        </Badge>
                      )}
                      {waitingForVendor && (
                        <Badge color="orange" variant="filled" size="sm">
                          ⏳ Waiting for Vendor to Answer Your {formatShortMoney(bid.pendingCounterPrice)} Offer
                        </Badge>
                      )}
                      {vendorCountered && (
                        <Badge color="teal" variant="filled" size="sm">
                          🎉 Vendor Countered {formatShortMoney(bid.bidPrice)} — Tap Accept to Lock!
                        </Badge>
                      )}
                    </Group>

                    <Group gap="md" wrap="wrap">
                      <Text size="sm" fw={600}>
                        👷 Driver: {bid.driverName}
                      </Text>
                      <Badge
                        size="sm"
                        color="yellow"
                        variant="light"
                        leftSection={<IconStar size={12} />}
                      >
                        {bid.providerRating}
                      </Badge>
                      <Badge
                        size="sm"
                        color="blue"
                        variant="light"
                        leftSection={<IconClock size={12} />}
                      >
                        {bid.etaMinutes} min away ({bid.distanceToPickupKm} km)
                      </Badge>
                    </Group>

                    <Group gap={6} wrap="wrap">
                      <Badge size="xs" variant="outline" color="gray">
                        🚛 {bid.truckType}
                      </Badge>
                      {bid.includesWinch && (
                        <Badge size="xs" color="cyan" variant="light">
                          🪝 Winch Included
                        </Badge>
                      )}
                      <Badge size="xs" color="grape" variant="light">
                        🔥 {bid.includesWarmCabSeats} Warm Cab Seats
                      </Badge>
                      {bid.acceptsCaaReimbursement && (
                        <Badge size="xs" color="indigo" variant="light">
                          🛡️ CAA/AAA Receipt OK
                        </Badge>
                      )}
                    </Group>

                    {bid.notes && (
                      <Text size="xs" c="dimmed" fs="italic" mt={2}>
                        "{bid.notes}"
                      </Text>
                    )}
                  </Stack>

                  {/* Right: Big Price Box & Giant Action Buttons */}
                  <Stack align="flex-end" gap="xs" miw={220}>
                    <Box ta="right">
                      {bid.initialBidPrice > bid.bidPrice && (
                        <Text size="sm" c="dimmed" td="line-through">
                          Was {formatShortMoney(bid.initialBidPrice)}
                        </Text>
                      )}
                      <Text fz={34} fw={900} lh={1} c="dark">
                        {formatShortMoney(bid.bidPrice)}{" "}
                        <Text span size="sm" fw={600} c="dimmed">
                          CAD
                        </Text>
                      </Text>
                      {waitingForVendor && (
                        <Text size="sm" fw={700} c="orange.8" mt={4}>
                          Your Counter: {formatShortMoney(bid.pendingCounterPrice)} CAD
                        </Text>
                      )}
                    </Box>

                    <Group gap="xs" wrap="wrap" justify="flex-end">
                      <Button
                        size="md"
                        radius="xl"
                        variant="light"
                        color="orange"
                        leftSection={<IconHeartHandshake size={18} />}
                        onClick={() => openNegotiateModal(bid)}
                        disabled={busyBidCode === bid.bidCode}
                      >
                        {waitingForVendor ? "Change My Offer" : "Offer My Price"}
                      </Button>

                      <Button
                        size="md"
                        radius="xl"
                        color="green"
                        leftSection={<IconCheck size={18} />}
                        loading={busyBidCode === bid.bidCode}
                        onClick={() => handleAcceptNow(bid)}
                      >
                        Accept {formatShortMoney(bid.bidPrice)} & Lock
                      </Button>
                    </Group>
                  </Stack>
                </Group>

                {/* Live Negotiation History Strip (when any back-and-forth happened) */}
                {Array.isArray(bid.negotiationHistory) && bid.negotiationHistory.length > 1 && (
                  <>
                    <Divider my="sm" label="🤝 Live Price Negotiation History" labelPosition="left" />
                    <Group gap="xs" wrap="wrap">
                      {bid.negotiationHistory.map((h, idx) => (
                        <Badge
                          key={idx}
                          size="md"
                          radius="md"
                          variant="light"
                          color={
                            h.actor === "MOTORIST"
                              ? "orange"
                              : h.action === "ACCEPTED_DEAL"
                                ? "green"
                                : "blue"
                          }
                        >
                          {h.actor === "MOTORIST" ? "🚗 You" : "🚛 Vendor"}:{" "}
                          {h.action === "INITIAL_BID"
                            ? `Quoted ${formatShortMoney(h.amount)}`
                            : h.action === "COUNTER_OFFER"
                              ? `Offered ${formatShortMoney(h.amount)}`
                              : h.action === "PRICE_UPDATED"
                                ? `Lowered to ${formatShortMoney(h.amount)}`
                                : h.action === "DECLINED_COUNTER"
                                  ? `Kept ${formatShortMoney(h.amount)}`
                                  : `Agreed ${formatShortMoney(h.amount)}!`}
                        </Badge>
                      ))}
                    </Group>
                  </>
                )}

                {waitingForVendor && (
                  <Alert color="orange" radius="md" mt="sm" py="xs">
                    <Group justify="space-between" align="center" wrap="wrap">
                      <Text size="sm" fw={600}>
                        ⏳ Sent your {formatShortMoney(bid.pendingCounterPrice)} offer to {bid.providerName}! As soon as they click "Agree", your deal locks automatically and you jump to Live Tracking!
                      </Text>
                      <Button size="xs" variant="light" color="orange" onClick={onOpenTowPortal}>
                        Answer as Vendor →
                      </Button>
                    </Group>
                  </Alert>
                )}

                {declined && (
                  <Alert color="gray" radius="md" mt="sm" py="xs">
                    <Text size="xs">
                      Vendor kept their price at {formatShortMoney(bid.bidPrice)}. You can accept {formatShortMoney(bid.bidPrice)}, send another counter-offer, or pick another truck!
                    </Text>
                  </Alert>
                )}
              </Card>
            );
          })}
        </Stack>
      )}

      {/* Kid-Friendly Counter-Offer / Negotiate Modal */}
      <Modal
        opened={Boolean(negotiateBid)}
        onClose={() => setNegotiateBid(null)}
        radius="xl"
        size="md"
        centered
        zIndex={1000}
        overlayProps={{ backgroundOpacity: 0.55, blur: 3 }}
        title={
          <Group gap="xs">
            <ThemeIcon color="orange" radius="xl" variant="light">
              <IconHeartHandshake size={18} />
            </ThemeIcon>
            <Text fw={800} size="lg">
              Negotiate Price with {negotiateBid?.providerName}
            </Text>
          </Group>
        }
      >
        {negotiateBid && (
          <Stack gap="md">
            <Paper withBorder radius="lg" p="md" bg="gray.0">
              <Group justify="space-between">
                <div>
                  <Text size="xs" c="dimmed" fw={700} tt="uppercase">
                    Tow Truck Asked
                  </Text>
                  <Text fz={24} fw={800}>
                    {formatShortMoney(negotiateBid.bidPrice)} CAD
                  </Text>
                </div>
                <div style={{ textAlign: "right" }}>
                  <Text size="xs" c="teal.8" fw={700} tt="uppercase">
                    Your Savings If Agreed
                  </Text>
                  <Text fz={24} fw={800} c="teal.7">
                    {offerAmount < negotiateBid.bidPrice
                      ? `Save ${formatShortMoney(negotiateBid.bidPrice - offerAmount)}`
                      : "$0"}
                  </Text>
                </div>
              </Group>
            </Paper>

            {/* Quick Tap Buttons */}
            <div>
              <Text size="sm" fw={700} mb={6}>
                Quick Tap — Pick Your Price:
              </Text>
              <Group gap="xs" wrap="wrap">
                {[5, 10, 15, 20, 25].map((off) => {
                  const target = Math.max(25, Math.round(negotiateBid.bidPrice - off));
                  const isPicked = Number(offerAmount) === target;
                  return (
                    <Button
                      key={off}
                      size="sm"
                      radius="xl"
                      variant={isPicked ? "filled" : "light"}
                      color={isPicked ? "orange" : "blue"}
                      onClick={() => setOfferAmount(target)}
                    >
                      -${off} ({formatShortMoney(target)})
                    </Button>
                  );
                })}
              </Group>
            </div>

            {/* Big Number Input + Slider */}
            <NumberInput
              label="Or Type Your Exact Offer (CAD)"
              size="lg"
              radius="md"
              prefix="$"
              min={20}
              max={negotiateBid.bidPrice}
              value={offerAmount}
              onChange={(v) => setOfferAmount(Number(v || 20))}
            />

            <Slider
              min={Math.max(20, Math.round(negotiateBid.bidPrice * 0.5))}
              max={negotiateBid.bidPrice}
              step={1}
              value={Math.min(negotiateBid.bidPrice, Math.max(20, Number(offerAmount)))}
              onChange={setOfferAmount}
              color="orange"
              size="lg"
              marks={[
                { value: Math.max(20, Math.round(negotiateBid.bidPrice * 0.65)), label: "Bold" },
                { value: Math.max(20, Math.round(negotiateBid.bidPrice * 0.85)), label: "Fair" },
                { value: negotiateBid.bidPrice, label: `$${negotiateBid.bidPrice}` },
              ]}
              mb="md"
            />

            {/* Quick Note Chips */}
            <div>
              <Text size="xs" fw={700} c="dimmed" mb={6}>
                Optional friendly message:
              </Text>
              <Group gap={6} mb="xs" wrap="wrap">
                {QUICK_NOTES.map((qn) => (
                  <Badge
                    key={qn}
                    size="sm"
                    variant={offerNote === qn ? "filled" : "light"}
                    color="blue"
                    style={{ cursor: "pointer" }}
                    onClick={() => setOfferNote(qn)}
                  >
                    {qn}
                  </Badge>
                ))}
              </Group>
              <TextInput
                radius="md"
                placeholder="Write a short note (optional)"
                leftSection={<IconMessageCircle size={15} />}
                value={offerNote}
                onChange={(e) => setOfferNote(e.target.value)}
              />
            </div>

            <Alert color="teal" radius="md" icon={<IconBolt size={18} />}>
              <Text size="sm" fw={600}>
                Deal Promise: If {negotiateBid.providerName} agrees to{" "}
                <b>{formatShortMoney(offerAmount)} CAD</b>, your deal locks automatically and they start coming to you!
              </Text>
            </Alert>

            <Group justify="flex-end" mt="xs">
              <Button variant="subtle" color="gray" onClick={() => setNegotiateBid(null)}>
                Cancel
              </Button>
              <Button
                size="lg"
                radius="xl"
                color="orange"
                leftSection={<IconHeartHandshake size={20} />}
                loading={busyBidCode === negotiateBid.bidCode}
                onClick={handleSendCounter}
              >
                Send {formatShortMoney(offerAmount)} Offer
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Stack>
  );
}
