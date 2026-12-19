import React, { useState } from "react";
import {
  Badge,
  Box,
  Button,
  Card,
  Divider,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Table,
  Text,
  ThemeIcon,
  Title,
} from "@mantine/core";
import {
  IconCheck,
  IconCopy,
  IconPrinter,
  IconReceipt,
  IconShieldCheck,
} from "@tabler/icons-react";
import { formatDateTime, formatMoney, PAYMENT_METHODS } from "../constants";

export function OfficialReceiptCard({ sos, payment }) {
  const [copied, setCopied] = useState(false);

  if (!payment) return null;

  const methodInfo =
    PAYMENT_METHODS.find((m) => m.value === payment.paymentMethod) || PAYMENT_METHODS[0];
  const currency = payment.currency || "CAD";

  const handlePrint = () => {
    window.print();
  };

  const handleCopy = async () => {
    const lines = [
      `HWYRESCUE OFFICIAL ROADSIDE RECEIPT`,
      `Receipt #: ${payment.paymentCode}`,
      `SOS Ref: ${payment.sosCode}`,
      `Date: ${formatDateTime(payment.paidAt)}`,
      `Status: PAID`,
      `Customer: ${payment.payerName}`,
      sos?.vehicle
        ? `Vehicle: ${sos.vehicle.year} ${sos.vehicle.color} ${sos.vehicle.make} ${sos.vehicle.model} (${sos.vehicle.licensePlate || "N/A"})`
        : "",
      `Tow Vendor: ${payment.providerName}`,
      sos?.pickup?.address ? `Pickup: ${sos.pickup.address}` : "",
      sos?.dropoff?.address ? `Drop-off: ${sos.dropoff.mechanicName || sos.dropoff.address}` : "",
      payment.negotiatedSavings > 0
        ? `Original Quote: ${formatMoney(payment.originalBidAmount, currency)} | Negotiated Savings: -${formatMoney(payment.negotiatedSavings, currency)}`
        : "",
      `Agreed Tow Price: ${formatMoney(payment.towBidAmount, currency)}`,
      `Dispatch Fee: ${formatMoney(payment.dispatchFee, currency)}`,
      `${payment.taxLabel}: ${formatMoney(payment.taxAmount, currency)}`,
      payment.tipAmount > 0 ? `Driver Tip: ${formatMoney(payment.tipAmount, currency)}` : "",
      `TOTAL PAID: ${formatMoney(payment.totalCharged, currency)} (${currency})`,
      `Payment Method: ${methodInfo.label}${payment.cardLast4 ? ` •••• ${payment.cardLast4}` : ""}`,
      payment.claimReferenceCode
        ? `Roadside Claim Ref: ${payment.claimReferenceCode} (Est. Reimbursement: ${formatMoney(payment.estimatedReimbursementAmount, currency)})`
        : "",
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await navigator.clipboard.writeText(lines);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <Card
      withBorder
      radius="xl"
      p={{ base: "md", sm: "xl" }}
      shadow="md"
      className="hwy-printable-receipt"
      style={{
        borderWidth: 2,
        borderColor: "#2b8a3e",
        background: "#ffffff",
      }}
    >
      {/* Receipt Header */}
      <Group justify="space-between" align="flex-start" wrap="wrap" gap="md" mb="md">
        <Group gap="sm">
          <ThemeIcon size={50} radius="xl" color="green" variant="filled">
            <IconReceipt size={28} />
          </ThemeIcon>
          <div>
            <Group gap="xs">
              <Title order={3}>Official Roadside Rescue Receipt</Title>
              <Badge color="green" variant="filled" size="md">
                PAID ✓
              </Badge>
            </Group>
            <Text size="sm" c="dimmed">
              Receipt #{payment.paymentCode} • SOS #{payment.sosCode} • {formatDateTime(payment.paidAt)}
            </Text>
          </div>
        </Group>

        <Group gap="xs" className="hwy-no-print">
          <Button
            variant="light"
            color={copied ? "green" : "blue"}
            radius="xl"
            leftSection={copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
            onClick={handleCopy}
          >
            {copied ? "Copied!" : "Copy Receipt"}
          </Button>
          <Button
            color="green"
            radius="xl"
            leftSection={<IconPrinter size={16} />}
            onClick={handlePrint}
          >
            Print / Save PDF
          </Button>
        </Group>
      </Group>

      <Divider my="sm" />

      {/* Parties & Route Summary */}
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md" my="md">
        <Paper withBorder radius="lg" p="sm" bg="gray.0">
          <Text size="xs" fw={700} c="dimmed" tt="uppercase">
            Billed To & Vehicle
          </Text>
          <Text fw={700} size="md" mt={4}>
            {payment.payerName}
          </Text>
          {sos?.motoristPhone && (
            <Text size="xs" c="dimmed">
              Phone: {sos.motoristPhone}
            </Text>
          )}
          {sos?.vehicle && (
            <Text size="sm" mt={4}>
              🚗 {sos.vehicle.year} {sos.vehicle.color} {sos.vehicle.make} {sos.vehicle.model}{" "}
              {sos.vehicle.licensePlate ? `(${sos.vehicle.licensePlate})` : ""}
            </Text>
          )}
        </Paper>

        <Paper withBorder radius="lg" p="sm" bg="gray.0">
          <Text size="xs" fw={700} c="dimmed" tt="uppercase">
            Tow Service Provider
          </Text>
          <Text fw={700} size="md" mt={4}>
            🚛 {payment.providerName}
          </Text>
          {sos?.lockedBid?.driverName && (
            <Text size="xs" c="dimmed">
              Driver: {sos.lockedBid.driverName} • {sos.lockedBid.truckType || "Tow Truck"}{" "}
              {sos.lockedBid.truckPlate ? `(${sos.lockedBid.truckPlate})` : ""}
            </Text>
          )}
          {sos?.pickup?.address && (
            <Text size="xs" mt={4}>
              📍 {sos.pickup.address} → 🏁 {sos.dropoff?.mechanicName || sos.dropoff?.address}
              {sos.towDistanceKm ? ` (${sos.towDistanceKm} km)` : ""}
            </Text>
          )}
        </Paper>
      </SimpleGrid>

      {/* Negotiated Savings Highlight */}
      {payment.negotiatedSavings > 0 && (
        <Paper
          radius="lg"
          p="sm"
          mb="md"
          style={{ background: "#ebfbee", border: "1px solid #8ce99a" }}
        >
          <Group justify="space-between" align="center" wrap="wrap">
            <Text size="sm" fw={700} c="green.9">
              🎉 Great Negotiation! Original quote was {formatMoney(payment.originalBidAmount, currency)} — you negotiated it down to{" "}
              {formatMoney(payment.towBidAmount, currency)}!
            </Text>
            <Badge color="green" size="lg" variant="filled">
              YOU SAVED {formatMoney(payment.negotiatedSavings, currency)}
            </Badge>
          </Group>
        </Paper>
      )}

      {/* Itemized Cost Breakdown Table */}
      <Table withTableBorder withColumnBorders={false} verticalSpacing="sm" fz="sm">
        <Table.Tbody>
          {payment.negotiatedSavings > 0 && (
            <Table.Tr>
              <Table.Td c="dimmed">Original Vendor Quote</Table.Td>
              <Table.Td ta="right" c="dimmed" td="line-through">
                {formatMoney(payment.originalBidAmount, currency)}
              </Table.Td>
            </Table.Tr>
          )}
          <Table.Tr>
            <Table.Td fw={600}>
              Agreed Tow Service Price {payment.negotiatedSavings > 0 ? "(Negotiated)" : ""}
            </Table.Td>
            <Table.Td ta="right" fw={700}>
              {formatMoney(payment.towBidAmount, currency)}
            </Table.Td>
          </Table.Tr>
          <Table.Tr>
            <Table.Td>Platform Dispatch & Live GPS Safety Fee</Table.Td>
            <Table.Td ta="right">{formatMoney(payment.dispatchFee, currency)}</Table.Td>
          </Table.Tr>
          <Table.Tr>
            <Table.Td>{payment.taxLabel}</Table.Td>
            <Table.Td ta="right">{formatMoney(payment.taxAmount, currency)}</Table.Td>
          </Table.Tr>
          {payment.tipAmount > 0 && (
            <Table.Tr>
              <Table.Td>Driver Appreciation Tip</Table.Td>
              <Table.Td ta="right">{formatMoney(payment.tipAmount, currency)}</Table.Td>
            </Table.Tr>
          )}
          <Table.Tr style={{ background: "#f1f3f5" }}>
            <Table.Td fw={900} fz="md">
              TOTAL PAID ({currency})
            </Table.Td>
            <Table.Td ta="right" fw={900} fz="lg" c="green.8">
              {formatMoney(payment.totalCharged, currency)}
            </Table.Td>
          </Table.Tr>
        </Table.Tbody>
      </Table>

      {/* Payment Method & Claim Reimbursement */}
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm" mt="md">
        <Paper withBorder radius="md" p="sm">
          <Text size="xs" c="dimmed" fw={700} tt="uppercase">
            Payment Method
          </Text>
          <Text fw={700} size="sm" mt={2}>
            {methodInfo.emoji} {methodInfo.label}
            {methodInfo.needsCard && payment.cardLast4
              ? ` (${payment.cardBrand || "Card"} •••• ${payment.cardLast4})`
              : ""}
          </Text>
          <Text size="xs" c="teal.7">
            Verified & Recorded in Rescue History
          </Text>
        </Paper>

        {payment.roadsideCoverageProvider && payment.roadsideCoverageProvider !== "NONE" ? (
          <Paper withBorder radius="md" p="sm" bg="indigo.0">
            <Group gap={6}>
              <IconShieldCheck size={16} color="#3b5bdb" />
              <Text size="xs" c="indigo.9" fw={700} tt="uppercase">
                Roadside Claim Reference
              </Text>
            </Group>
            <Text fw={800} size="sm" c="indigo.9" mt={2}>
              {payment.claimReferenceCode} ({payment.roadsideCoverageProvider})
            </Text>
            <Text size="xs" c="indigo.8">
              Est. Reimbursement: <b>{formatMoney(payment.estimatedReimbursementAmount, currency)}</b> • Net Out-of-Pocket:{" "}
              <b>{formatMoney(payment.netAfterReimbursement, currency)}</b>
            </Text>
          </Paper>
        ) : (
          <Paper withBorder radius="md" p="sm">
            <Text size="xs" c="dimmed" fw={700} tt="uppercase">
              Insurance / Tax Note
            </Text>
            <Text size="xs" c="dimmed" mt={2}>
              Keep this official receipt for CAA, AAA, auto insurance, or credit card roadside reimbursement claims.
            </Text>
          </Paper>
        )}
      </SimpleGrid>
    </Card>
  );
}
