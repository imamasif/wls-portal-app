import React, { useMemo, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  Divider,
  Grid,
  Group,
  NumberInput,
  Paper,
  Rating,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  ThemeIcon,
  Title,
} from "@mantine/core";
import {
  IconCheck,
  IconCreditCard,
  IconHistory,
  IconPlus,
  IconShieldCheck,
  IconStar,
} from "@tabler/icons-react";
import {
  COVERAGE_OPTIONS,
  formatMoney,
  formatShortMoney,
  PAYMENT_METHODS,
  TAX_REGIONS,
} from "../constants";
import { OfficialReceiptCard } from "./OfficialReceiptCard";

const COMPLIMENT_TAGS = [
  "Super Fast Arrival!",
  "Fair Negotiated Price!",
  "Very Friendly & Kind",
  "Careful With My Car",
  "Warm & Safe Cab",
];

export function Step4PaymentAndReceipt({
  sos,
  payment,
  onCheckout,
  onSubmitReview,
  onGoToHistory,
  onStartNewRescue,
}) {
  const locked = sos?.lockedBid;

  const [paymentMethod, setPaymentMethod] = useState("CREDIT_CARD");
  const [payerName, setPayerName] = useState(sos?.motoristName || "Sarah Patel");
  const [cardBrand, setCardBrand] = useState("Visa");
  const [cardNumber, setCardNumber] = useState("4242 4242 4242 4242");
  const [cardExpiry, setCardExpiry] = useState("12/28");
  const [region, setRegion] = useState("ON");
  const [tipAmount, setTipAmount] = useState(5);
  const [coverageProvider, setCoverageProvider] = useState(
    sos?.roadsideCoverage?.provider || "NONE"
  );
  const [membershipId, setMembershipId] = useState(sos?.roadsideCoverage?.membershipId || "");
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");

  // Review state
  const [overallRating, setOverallRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [selectedTags, setSelectedTags] = useState(["Fair Negotiated Price!"]);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewDone, setReviewDone] = useState(Boolean(sos?.reviewSubmitted));

  const selectedMethodObj =
    PAYMENT_METHODS.find((m) => m.value === paymentMethod) || PAYMENT_METHODS[0];
  const selectedRegionObj = TAX_REGIONS.find((r) => r.value === region) || TAX_REGIONS[0];
  const selectedCoverageObj =
    COVERAGE_OPTIONS.find((c) => c.value === coverageProvider) || COVERAGE_OPTIONS[0];

  const pricing = useMemo(() => {
    const towBidAmount = Number(locked?.bidPrice || 0);
    const originalBidAmount = Number(locked?.originalBidPrice ?? towBidAmount);
    const negotiatedSavings = Number(
      locked?.negotiatedSavings ?? Math.max(0, originalBidAmount - towBidAmount)
    );
    const dispatchFee = Number(Math.min(18, Math.max(5, towBidAmount * 0.06)).toFixed(2));
    const taxAmount = Number(((towBidAmount + dispatchFee) * selectedRegionObj.rate).toFixed(2));
    const tip = Number(tipAmount || 0);
    const total = Number((towBidAmount + dispatchFee + taxAmount + tip).toFixed(2));
    const estReimburse =
      selectedCoverageObj.cap > 0 ? Number(Math.min(total, selectedCoverageObj.cap).toFixed(2)) : 0;
    const netOutOfPocket = Number(Math.max(0, total - estReimburse).toFixed(2));
    return {
      towBidAmount,
      originalBidAmount,
      negotiatedSavings,
      dispatchFee,
      taxAmount,
      tip,
      total,
      estReimburse,
      netOutOfPocket,
    };
  }, [locked, selectedRegionObj, tipAmount, selectedCoverageObj]);

  if (!locked) {
    return (
      <Alert color="blue" radius="xl" title="Lock a Deal First">
        Accept or negotiate a tow truck bid in Step 2 first so we know your exact total!
      </Alert>
    );
  }

  const handlePayNow = async () => {
    setPayError("");
    if (!payerName.trim() || payerName.trim().length < 2) {
      setPayError("Please enter your full name for the official receipt.");
      return;
    }
    setPaying(true);
    try {
      await onCheckout({
        sosCode: sos.sosCode,
        payerName: payerName.trim(),
        paymentMethod,
        cardBrand,
        cardNumber: selectedMethodObj.needsCard ? cardNumber : "0000",
        cardExpiry: selectedMethodObj.needsCard ? cardExpiry : "12/28",
        region,
        tipAmount: Number(tipAmount || 0),
        roadsideCoverageProvider: coverageProvider,
        membershipId: membershipId.trim(),
      });
    } catch (err) {
      setPayError(err.message || "Payment failed. Please check details and try again.");
    } finally {
      setPaying(false);
    }
  };

  const toggleTag = (tag) => {
    setSelectedTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleReviewSubmit = async () => {
    setSubmittingReview(true);
    try {
      const fullComment = [selectedTags.join(" • "), reviewComment.trim()]
        .filter(Boolean)
        .join(" — ");
      await onSubmitReview({
        sosCode: sos.sosCode,
        reviewerName: payerName.trim() || sos.motoristName,
        overallRating: Number(overallRating || 5),
        responseSpeedRating: Number(overallRating || 5),
        professionalismRating: Number(overallRating || 5),
        fairPricingRating: Number(overallRating || 5),
        wouldRecommend: overallRating >= 4,
        comment: fullComment,
      });
      setReviewDone(true);
    } finally {
      setSubmittingReview(false);
    }
  };

  // PAID STATE -> OFFICIAL PRINTABLE RECEIPT + RATE DRIVER!
  if (payment) {
    return (
      <Stack gap="lg">
        <OfficialReceiptCard sos={sos} payment={payment} />

        {/* Rate Your Tow Driver Card */}
        <Card withBorder radius="xl" p="lg" shadow="sm" className="hwy-no-print">
          {reviewDone ? (
            <Alert color="green" radius="lg" icon={<IconCheck size={20} />} title="Thank You For Rating Your Driver!">
              <Group justify="space-between" align="center" wrap="wrap" mt="xs">
                <Text size="sm">
                  Your review helps other stranded drivers find fair, fast tow trucks! Everything is saved in your Rescue History.
                </Text>
                <Group gap="xs">
                  <Button radius="xl" variant="light" color="blue" leftSection={<IconHistory size={16} />} onClick={onGoToHistory}>
                    View My History & Stats
                  </Button>
                  <Button radius="xl" color="teal" leftSection={<IconPlus size={16} />} onClick={onStartNewRescue}>
                    Start New Request
                  </Button>
                </Group>
              </Group>
            </Alert>
          ) : (
            <Stack gap="md">
              <Group gap="sm">
                <ThemeIcon size={40} radius="xl" color="yellow" variant="light">
                  <IconStar size={22} />
                </ThemeIcon>
                <div>
                  <Title order={4}>How Did {locked.driverName} Do?</Title>
                  <Text size="sm" c="dimmed">
                    Tap stars to rate {locked.providerName}
                  </Text>
                </div>
              </Group>

              <Rating value={overallRating} onChange={setOverallRating} size="xl" />

              <Group gap="xs" wrap="wrap">
                {COMPLIMENT_TAGS.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <Badge
                      key={tag}
                      size="md"
                      variant={active ? "filled" : "light"}
                      color={active ? "teal" : "gray"}
                      style={{ cursor: "pointer" }}
                      onClick={() => toggleTag(tag)}
                    >
                      {active ? "✓ " : "+ "}
                      {tag}
                    </Badge>
                  );
                })}
              </Group>

              <Textarea
                radius="md"
                placeholder="Write a quick thank-you note (optional)..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
              />

              <Group justify="space-between" wrap="wrap">
                <Button
                  variant="subtle"
                  color="gray"
                  leftSection={<IconHistory size={16} />}
                  onClick={onGoToHistory}
                >
                  Skip & View My History
                </Button>
                <Button
                  size="md"
                  radius="xl"
                  color="yellow"
                  c="dark"
                  loading={submittingReview}
                  onClick={handleReviewSubmit}
                >
                  ⭐ Save My Rating
                </Button>
              </Group>
            </Stack>
          )}
        </Card>
      </Stack>
    );
  }

  // UNPAID STATE -> SUPER EASY END-TO-END CHECKOUT FORM
  return (
    <Grid gutter="lg">
      <Grid.Col span={{ base: 12, lg: 7 }}>
        <Card withBorder radius="xl" p={{ base: "md", sm: "xl" }} shadow="sm">
          <Group gap="sm" mb="md">
            <ThemeIcon size={44} radius="xl" color="blue" variant="light">
              <IconCreditCard size={24} />
            </ThemeIcon>
            <div>
              <Title order={3}>Step 4: Choose How You Want To Pay</Title>
              <Text size="sm" c="dimmed">
                Tap any payment method below — you'll get an instant printable official receipt!
              </Text>
            </div>
          </Group>

          {/* Payment Method Visual Cards */}
          <Text fw={700} size="sm" mb="xs">
            1. Pick Payment Option:
          </Text>
          <SimpleGrid cols={{ base: 2, sm: 3 }} spacing="sm" mb="lg">
            {PAYMENT_METHODS.map((pm) => {
              const active = paymentMethod === pm.value;
              return (
                <Card
                  key={pm.value}
                  withBorder
                  radius="lg"
                  p="sm"
                  onClick={() => setPaymentMethod(pm.value)}
                  style={{
                    cursor: "pointer",
                    borderWidth: active ? 2 : 1,
                    borderColor: active ? "#1971c2" : "#dee2e6",
                    background: active ? "#e7f5ff" : "#fff",
                    textAlign: "center",
                  }}
                >
                  <Text fz={26} lh={1.1}>
                    {pm.emoji}
                  </Text>
                  <Text fw={700} size="sm" mt={4}>
                    {pm.label}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {pm.sub}
                  </Text>
                </Card>
              );
            })}
          </SimpleGrid>

          <Stack gap="sm">
            <Grid gutter="sm">
              <Grid.Col span={{ base: 12, sm: 6 }}>
                <TextInput
                  label="Name on Receipt"
                  required
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                />
              </Grid.Col>
              <Grid.Col span={{ base: 12, sm: 6 }}>
                <Select
                  label="Province / Tax Region"
                  data={TAX_REGIONS.map((r) => ({ value: r.value, label: r.label }))}
                  value={region}
                  onChange={(v) => v && setRegion(v)}
                />
              </Grid.Col>
            </Grid>

            {selectedMethodObj.needsCard && (
              <Grid gutter="sm">
                <Grid.Col span={{ base: 12, sm: 4 }}>
                  <Select
                    label="Card Type"
                    data={["Visa", "Mastercard", "Amex", "Interac Debit"]}
                    value={cardBrand}
                    onChange={(v) => v && setCardBrand(v)}
                  />
                </Grid.Col>
                <Grid.Col span={{ base: 12, sm: 5 }}>
                  <TextInput
                    label="Card Number"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                  />
                </Grid.Col>
                <Grid.Col span={{ base: 12, sm: 3 }}>
                  <TextInput
                    label="Expiry"
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(e.target.value)}
                  />
                </Grid.Col>
              </Grid>
            )}

            {!selectedMethodObj.needsCard && (
              <Alert color="teal" radius="md" py="xs">
                <Text size="sm">
                  {selectedMethodObj.emoji} <b>{selectedMethodObj.label}</b> selected — no card number needed! Tap Pay below to generate your verified receipt immediately.
                </Text>
              </Alert>
            )}

            <Divider my="xs" label="Optional Driver Tip" labelPosition="left" />
            <Group gap="xs" wrap="wrap">
              {[0, 5, 10, 15, 20].map((amt) => (
                <Button
                  key={amt}
                  size="sm"
                  radius="xl"
                  variant={Number(tipAmount) === amt ? "filled" : "light"}
                  color={Number(tipAmount) === amt ? "teal" : "gray"}
                  onClick={() => setTipAmount(amt)}
                >
                  {amt === 0 ? "No Tip" : `+$${amt}`}
                </Button>
              ))}
              <NumberInput
                size="xs"
                w={100}
                prefix="$"
                min={0}
                max={200}
                value={tipAmount}
                onChange={(v) => setTipAmount(Number(v || 0))}
              />
            </Group>

            <Divider my="xs" label="Roadside Reimbursement Claim (Optional)" labelPosition="left" />
            <Grid gutter="sm">
              <Grid.Col span={{ base: 12, sm: 7 }}>
                <Select
                  label="CAA / AAA / Credit Card Coverage"
                  leftSection={<IconShieldCheck size={15} />}
                  data={COVERAGE_OPTIONS.map((c) => ({ value: c.value, label: c.label }))}
                  value={coverageProvider}
                  onChange={(v) => v && setCoverageProvider(v)}
                />
              </Grid.Col>
              <Grid.Col span={{ base: 12, sm: 5 }}>
                <TextInput
                  label="Membership # (Optional)"
                  placeholder="e.g., CAA-ON-8849201"
                  value={membershipId}
                  onChange={(e) => setMembershipId(e.target.value)}
                />
              </Grid.Col>
            </Grid>

            {payError && (
              <Alert color="red" radius="md">
                {payError}
              </Alert>
            )}
          </Stack>
        </Card>
      </Grid.Col>

      {/* Right: Live Price Summary & Pay Now Button */}
      <Grid.Col span={{ base: 12, lg: 5 }}>
        <Card
          withBorder
          radius="xl"
          p="lg"
          shadow="md"
          style={{ borderWidth: 2, borderColor: "#228be6" }}
        >
          <Title order={4} mb="xs">
            🧾 Payment Summary
          </Title>
          <Text size="xs" c="dimmed" mb="md">
            Tow Vendor: <b>{locked.providerName}</b> ({locked.driverName})
          </Text>

          <Stack gap={8}>
            {pricing.negotiatedSavings > 0 && (
              <>
                <Group justify="space-between">
                  <Text size="sm" c="dimmed">
                    Original Quote
                  </Text>
                  <Text size="sm" c="dimmed" td="line-through">
                    {formatMoney(pricing.originalBidAmount, selectedRegionObj.currency)}
                  </Text>
                </Group>
                <Group justify="space-between">
                  <Text size="sm" fw={700} c="green.8">
                    🎉 Your Negotiation Savings
                  </Text>
                  <Badge color="green" variant="light">
                    -{formatMoney(pricing.negotiatedSavings, selectedRegionObj.currency)}
                  </Badge>
                </Group>
              </>
            )}

            <Group justify="space-between">
              <Text size="sm" fw={600}>
                Agreed Tow Price
              </Text>
              <Text size="sm" fw={700}>
                {formatMoney(pricing.towBidAmount, selectedRegionObj.currency)}
              </Text>
            </Group>
            <Group justify="space-between">
              <Text size="sm" c="dimmed">
                Dispatch & Live GPS Fee
              </Text>
              <Text size="sm">
                {formatMoney(pricing.dispatchFee, selectedRegionObj.currency)}
              </Text>
            </Group>
            <Group justify="space-between">
              <Text size="sm" c="dimmed">
                {selectedRegionObj.label.split("—")[1]?.trim() || "Tax"}
              </Text>
              <Text size="sm">
                {formatMoney(pricing.taxAmount, selectedRegionObj.currency)}
              </Text>
            </Group>
            {pricing.tip > 0 && (
              <Group justify="space-between">
                <Text size="sm" c="dimmed">
                  Driver Tip
                </Text>
                <Text size="sm">{formatMoney(pricing.tip, selectedRegionObj.currency)}</Text>
              </Group>
            )}

            <Divider my="xs" />

            <Group justify="space-between" align="baseline">
              <Text fw={800} size="lg">
                Total ({selectedRegionObj.currency})
              </Text>
              <Text fz={28} fw={900} c="blue.8">
                {formatMoney(pricing.total, selectedRegionObj.currency)}
              </Text>
            </Group>

            {pricing.estReimburse > 0 && (
              <Paper radius="md" p="xs" bg="indigo.0" mt={4}>
                <Text size="xs" c="indigo.9" fw={700}>
                  🛡️ Est. {coverageProvider} Reimbursement: {formatMoney(pricing.estReimburse, selectedRegionObj.currency)}
                </Text>
                <Text size="xs" c="indigo.8">
                  Your estimated net cost after claim: <b>{formatMoney(pricing.netOutOfPocket, selectedRegionObj.currency)}</b>
                </Text>
              </Paper>
            )}

            <Button
              size="xl"
              radius="xl"
              color="green"
              fullWidth
              mt="md"
              loading={paying}
              leftSection={<IconCheck size={22} />}
              onClick={handlePayNow}
              style={{ height: 58, fontSize: 17 }}
            >
              Pay {formatMoney(pricing.total, selectedRegionObj.currency)} & Get Receipt
            </Button>
          </Stack>
        </Card>
      </Grid.Col>
    </Grid>
  );
}
