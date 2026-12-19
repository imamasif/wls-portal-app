import React, { useEffect, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Modal,
  Paper,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  ThemeIcon,
  Title,
} from "@mantine/core";
import {
  IconAward,
  IconCheck,
  IconCreditCard,
  IconEye,
  IconHistory,
  IconPigMoney,
  IconReceipt,
  IconRefresh,
  IconSearch,
  IconStar,
  IconTruck,
} from "@tabler/icons-react";
import { hwyHelpApi } from "../api/hwyHelpApi";
import { formatDateTime, formatMoney, formatShortMoney, statusMeta } from "../constants";
import { OfficialReceiptCard } from "./OfficialReceiptCard";

export function RescueHistoryView({ onOpenRescue, onStartNewRescue }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [stats, setStats] = useState(null);
  const [items, setItems] = useState([]);
  const [filterTab, setFilterTab] = useState("ALL");
  const [search, setSearch] = useState("");
  const [receiptModalItem, setReceiptModalItem] = useState(null);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const data = await hwyHelpApi.getHistory();
      setStats(data.stats || {});
      setItems(data.history || []);
      setError("");
    } catch (err) {
      setError(err.message || "Could not load rescue history.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const filtered = items.filter((it) => {
    if (filterTab === "ACTIVE") {
      if (!["OPEN_FOR_BIDS", "EN_ROUTE_TO_PICKUP", "ARRIVED_AT_VEHICLE", "TOWING_TO_DROPOFF"].includes(it.status)) {
        return false;
      }
    } else if (filterTab === "COMPLETED") {
      if (it.status !== "COMPLETED") return false;
    } else if (filterTab === "PAID") {
      if (it.paymentStatus !== "PAID" && !it.payment) return false;
    } else if (filterTab === "NEGOTIATED") {
      if (!it.negotiationSummary?.wasNegotiated) return false;
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = [
        it.sosCode,
        it.motoristName,
        it.vehicle?.make,
        it.vehicle?.model,
        it.pickup?.address,
        it.dropoff?.mechanicName,
        it.dropoff?.address,
        it.lockedBid?.providerName,
        it.lockedBid?.driverName,
        it.payment?.paymentCode,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    }
    return true;
  });

  return (
    <Stack gap="lg">
      {/* Header Banner */}
      <Paper
        radius="xl"
        p="lg"
        style={{
          background: "linear-gradient(135deg, #364fc7 0%, #1971c2 55%, #0ca678 100%)",
          color: "white",
        }}
      >
        <Group justify="space-between" align="center" wrap="wrap" gap="md">
          <Group gap="sm">
            <ThemeIcon size={48} radius="xl" color="white" variant="white" c="blue.8">
              <IconHistory size={28} />
            </ThemeIcon>
            <div>
              <Title order={3} c="white">
                📜 My Rescue History, Achievements & Receipts
              </Title>
              <Text size="sm" c="blue.0">
                Track every roadside rescue you completed, how much money you saved negotiating, and print any official receipt anytime!
              </Text>
            </div>
          </Group>
          <Group gap="xs">
            <Button
              variant="light"
              color="white"
              radius="xl"
              leftSection={<IconRefresh size={16} />}
              loading={loading}
              onClick={loadHistory}
              style={{ background: "rgba(255,255,255,0.18)", color: "#fff" }}
            >
              Refresh
            </Button>
            <Button variant="white" color="dark" radius="xl" onClick={onStartNewRescue}>
              + Request New Help
            </Button>
          </Group>
        </Group>
      </Paper>

      {/* Big Friendly Achievement KPI Cards */}
      <SimpleGrid cols={{ base: 2, sm: 3, md: 5 }} spacing="md">
        <Paper withBorder radius="xl" p="md" bg="blue.0">
          <Group gap={8} mb={4}>
            <ThemeIcon color="blue" radius="xl" size="sm">
              <IconAward size={14} />
            </ThemeIcon>
            <Text size="xs" fw={800} c="blue.9" tt="uppercase">
              Helps Achieved
            </Text>
          </Group>
          <Text fz={32} fw={900} c="blue.9" lh={1.1}>
            {stats?.helpsAchieved ?? 0}
          </Text>
          <Text size="xs" c="dimmed" mt={2}>
            {stats?.totalRequests ?? 0} total SOS calls
          </Text>
        </Paper>

        <Paper withBorder radius="xl" p="md" bg="teal.0">
          <Group gap={8} mb={4}>
            <ThemeIcon color="teal" radius="xl" size="sm">
              <IconCheck size={14} />
            </ThemeIcon>
            <Text size="xs" fw={800} c="teal.9" tt="uppercase">
              Completed Safely
            </Text>
          </Group>
          <Text fz={32} fw={900} c="teal.9" lh={1.1}>
            {stats?.completedCount ?? 0}
          </Text>
          <Text size="xs" c="dimmed" mt={2}>
            {stats?.totalTowDistanceKm ?? 0} km towed total
          </Text>
        </Paper>

        <Paper withBorder radius="xl" p="md" bg="green.0">
          <Group gap={8} mb={4}>
            <ThemeIcon color="green" radius="xl" size="sm">
              <IconPigMoney size={14} />
            </ThemeIcon>
            <Text size="xs" fw={800} c="green.9" tt="uppercase">
              Negotiation Savings
            </Text>
          </Group>
          <Text fz={32} fw={900} c="green.8" lh={1.1}>
            {formatShortMoney(stats?.totalNegotiatedSavings ?? 0)}
          </Text>
          <Text size="xs" c="dimmed" mt={2}>
            Across {stats?.negotiatedDealsCount ?? 0} negotiated deals
          </Text>
        </Paper>

        <Paper withBorder radius="xl" p="md" bg="indigo.0">
          <Group gap={8} mb={4}>
            <ThemeIcon color="indigo" radius="xl" size="sm">
              <IconReceipt size={14} />
            </ThemeIcon>
            <Text size="xs" fw={800} c="indigo.9" tt="uppercase">
              Paid Receipts
            </Text>
          </Group>
          <Text fz={32} fw={900} c="indigo.9" lh={1.1}>
            {stats?.paidCount ?? 0}
          </Text>
          <Text size="xs" c="dimmed" mt={2}>
            Total: {formatMoney(stats?.totalPaidAmount ?? 0)}
          </Text>
        </Paper>

        <Paper withBorder radius="xl" p="md" bg="yellow.0">
          <Group gap={8} mb={4}>
            <ThemeIcon color="yellow" radius="xl" size="sm" c="dark">
              <IconStar size={14} />
            </ThemeIcon>
            <Text size="xs" fw={800} c="yellow.9" tt="uppercase">
              Avg Rating
            </Text>
          </Group>
          <Text fz={32} fw={900} c="dark" lh={1.1}>
            {stats?.averageRating != null ? `${stats.averageRating} ★` : "—"}
          </Text>
          <Text size="xs" c="dimmed" mt={2}>
            {stats?.activeCount ?? 0} active right now
          </Text>
        </Paper>
      </SimpleGrid>

      {/* Search & Filter Controls */}
      <Card withBorder radius="xl" p="md">
        <Group justify="space-between" wrap="wrap" gap="sm">
          <SegmentedControl
            radius="xl"
            value={filterTab}
            onChange={setFilterTab}
            data={[
              { label: `All (${items.length})`, value: "ALL" },
              { label: "Live / Active", value: "ACTIVE" },
              { label: "Completed", value: "COMPLETED" },
              { label: "Paid Receipts", value: "PAID" },
              { label: "Negotiated Deals", value: "NEGOTIATED" },
            ]}
          />
          <TextInput
            radius="xl"
            w={{ base: "100%", sm: 280 }}
            placeholder="Search SOS #, car, driver, receipt..."
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </Group>
      </Card>

      {error && (
        <Alert color="red" radius="lg">
          {error}
        </Alert>
      )}

      {/* History List */}
      {filtered.length === 0 ? (
        <Card withBorder radius="xl" p="xl" ta="center">
          <Text fz={42}>📋</Text>
          <Title order={4} mt="xs">
            No Rescue Records Match This Filter
          </Title>
          <Text size="sm" c="dimmed" mt={4}>
            Start a roadside help request and every bid, negotiation, live tracking job, and receipt will appear right here!
          </Text>
        </Card>
      ) : (
        <Stack gap="md">
          {filtered.map((item) => {
            const meta = statusMeta(item.status);
            const neg = item.negotiationSummary || {};
            const isPaid = Boolean(item.payment || item.paymentStatus === "PAID");
            const isActive = [
              "OPEN_FOR_BIDS",
              "EN_ROUTE_TO_PICKUP",
              "ARRIVED_AT_VEHICLE",
              "TOWING_TO_DROPOFF",
            ].includes(item.status);

            return (
              <Card key={item.sosCode} withBorder radius="xl" p="lg" shadow="xs">
                <Group justify="space-between" align="flex-start" wrap="wrap" gap="md">
                  <Stack gap={6} style={{ flex: 1, minWidth: 260 }}>
                    <Group gap="xs" wrap="wrap">
                      <Badge color="dark" variant="filled">
                        {item.sosCode}
                      </Badge>
                      <Badge color={meta.color} variant="light">
                        {meta.emoji} {meta.label}
                      </Badge>
                      {isPaid ? (
                        <Badge color="green" variant="filled">
                          🧾 PAID ({item.payment?.paymentCode || "Receipt Ready"})
                        </Badge>
                      ) : item.lockedBid ? (
                        <Badge color="orange" variant="light">
                          💳 Unpaid
                        </Badge>
                      ) : null}
                      {neg.negotiatedSavings > 0 && (
                        <Badge color="teal" variant="light">
                          🤝 Negotiated {formatShortMoney(neg.originalPrice)} →{" "}
                          {formatShortMoney(neg.finalPrice)} (Saved{" "}
                          {formatShortMoney(neg.negotiatedSavings)}!)
                        </Badge>
                      )}
                      {item.review && (
                        <Badge color="yellow" variant="light" c="dark">
                          ⭐ {item.review.overallRating}/5 Rated
                        </Badge>
                      )}
                    </Group>

                    <Title order={4}>
                      {item.vehicle?.year} {item.vehicle?.color} {item.vehicle?.make}{" "}
                      {item.vehicle?.model}{" "}
                      <Text span size="sm" fw={500} c="dimmed">
                        • {(item.issueTypes || [item.issueType]).map((x) => x.replaceAll("_", " ")).join(", ")}
                      </Text>
                    </Title>

                    <Text size="sm" c="dimmed">
                      📍 {item.pickup?.address} → 🏁 {item.dropoff?.mechanicName || item.dropoff?.address} (
                      {item.towDistanceKm} km)
                    </Text>

                    <Group gap="md" wrap="wrap">
                      <Text size="xs" c="dimmed">
                        🕒 {formatDateTime(item.createdAt)}
                      </Text>
                      {item.lockedBid ? (
                        <Text size="xs" fw={600}>
                          🚛 {item.lockedBid.providerName} ({item.lockedBid.driverName})
                        </Text>
                      ) : (
                        <Text size="xs" c="blue">
                          💬 {item.bidsCount || 0} bids received
                        </Text>
                      )}
                    </Group>
                  </Stack>

                  {/* Right: Price & Action Buttons */}
                  <Stack align="flex-end" gap="xs" miw={200}>
                    {item.payment ? (
                      <div style={{ textAlign: "right" }}>
                        <Text size="xs" c="dimmed">
                          Total Paid
                        </Text>
                        <Text fz={24} fw={900} c="green.8" lh={1.1}>
                          {formatMoney(item.payment.totalCharged, item.payment.currency)}
                        </Text>
                      </div>
                    ) : item.lockedBid ? (
                      <div style={{ textAlign: "right" }}>
                        <Text size="xs" c="dimmed">
                          Locked Deal
                        </Text>
                        <Text fz={24} fw={900} c="blue.8" lh={1.1}>
                          {formatShortMoney(item.lockedBid.bidPrice)} CAD
                        </Text>
                      </div>
                    ) : null}

                    <Group gap="xs" wrap="wrap" justify="flex-end">
                      {item.payment && (
                        <Button
                          size="sm"
                          radius="xl"
                          color="green"
                          leftSection={<IconReceipt size={16} />}
                          onClick={() => setReceiptModalItem(item)}
                        >
                          View / Print Receipt
                        </Button>
                      )}
                      {item.lockedBid && !isPaid && (
                        <Button
                          size="sm"
                          radius="xl"
                          color="blue"
                          leftSection={<IconCreditCard size={16} />}
                          onClick={() => onOpenRescue(item.sosCode, 3)}
                        >
                          Pay Now
                        </Button>
                      )}
                      {isActive && (
                        <Button
                          size="sm"
                          radius="xl"
                          variant="light"
                          color="teal"
                          leftSection={<IconEye size={16} />}
                          onClick={() =>
                            onOpenRescue(item.sosCode, item.status === "OPEN_FOR_BIDS" ? 1 : 2)
                          }
                        >
                          Open Live View
                        </Button>
                      )}
                    </Group>
                  </Stack>
                </Group>
              </Card>
            );
          })}
        </Stack>
      )}

      {/* Official Receipt Modal */}
      <Modal
        opened={Boolean(receiptModalItem)}
        onClose={() => setReceiptModalItem(null)}
        size="lg"
        radius="xl"
        centered
        zIndex={1000}
        overlayProps={{ backgroundOpacity: 0.55, blur: 3 }}
        title={<Text fw={800}>Official Rescue Receipt — {receiptModalItem?.sosCode}</Text>}
      >
        {receiptModalItem && (
          <OfficialReceiptCard sos={receiptModalItem} payment={receiptModalItem.payment} />
        )}
      </Modal>
    </Stack>
  );
}
