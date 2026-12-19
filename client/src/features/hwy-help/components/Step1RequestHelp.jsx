import React, { useEffect, useState } from "react";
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
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
  ThemeIcon,
  Title,
} from "@mantine/core";
import {
  IconArrowRight,
  IconCar,
  IconCheck,
  IconCurrentLocation,
  IconMapPin,
  IconPhone,
  IconShieldCheck,
  IconTool,
} from "@tabler/icons-react";
import { hwyHelpApi } from "../api/hwyHelpApi";
import {
  CAR_COLORS,
  CAR_YEARS,
  COVERAGE_OPTIONS,
  DRIVETRAIN_OPTIONS,
  FALLBACK_MODELS_BY_MAKE,
  ISSUE_OPTIONS,
  POPULAR_MAKES,
  WEATHER_OPTIONS,
} from "../constants";
import { LiveRescueMap } from "./LiveRescueMap";

function brandBadgeColor(brand = "") {
  const b = brand.toLowerCase();
  if (b.includes("mr. lube")) return "yellow";
  if (b.includes("canadian tire")) return "red";
  if (b.includes("midas")) return "orange";
  if (b.includes("costco")) return "blue";
  return "teal";
}

export function Step1RequestHelp({
  pickup,
  setPickup,
  dropoff,
  setDropoff,
  searchRadiusKm,
  setSearchRadiusKm,
  nearbyMechanics,
  nearbyTrucks,
  gpsStatus,
  onUseLiveGps,
  onSubmitSos,
  submitting,
}) {
  const [selectedIssues, setSelectedIssues] = useState(["FLAT_TIRE"]);
  const [customDropoffText, setCustomDropoffText] = useState("");
  const [issueDescription, setIssueDescription] = useState("");
  const [motoristName, setMotoristName] = useState("Sarah Patel");
  const [motoristPhone, setMotoristPhone] = useState("416-555-0192");
  const [motoristEmail, setMotoristEmail] = useState("");
  const [make, setMake] = useState("Honda");
  const [model, setModel] = useState("CR-V");
  const [modelOptions, setModelOptions] = useState(FALLBACK_MODELS_BY_MAKE.Honda);
  const [year, setYear] = useState("2022");
  const [color, setColor] = useState("Pearl White");
  const [licensePlate, setLicensePlate] = useState("CYTR-409");
  const [drivetrain, setDrivetrain] = useState("AWD");
  const [weatherCondition, setWeatherCondition] = useState("CLEAR");
  const [hasFamilyWithKids, setHasFamilyWithKids] = useState(false);
  const [kidsCount, setKidsCount] = useState(2);
  const [coverageProvider, setCoverageProvider] = useState("NONE");
  const [membershipId, setMembershipId] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Auto-fetch NHTSA car models whenever make or year changes
  useEffect(() => {
    let cancelled = false;
    const fallback = FALLBACK_MODELS_BY_MAKE[make] || ["Sedan", "SUV", "Truck", "Hatchback"];
    setModelOptions(fallback);
    hwyHelpApi.fetchModelsForMake(make, year).then((liveModels) => {
      if (cancelled || !liveModels.length) return;
      const merged = Array.from(new Set([...liveModels, ...fallback]));
      setModelOptions(merged);
    });
    return () => {
      cancelled = true;
    };
  }, [make, year]);

  // Auto-pick closest mechanic on first load if none chosen
  useEffect(() => {
    if (!dropoff?.address && nearbyMechanics.length > 0 && !customDropoffText) {
      const first = nearbyMechanics[0];
      setDropoff({
        lat: first.effectiveLocation?.lat ?? first.homeLocation?.lat ?? pickup.lat + 0.04,
        lng: first.effectiveLocation?.lng ?? first.homeLocation?.lng ?? pickup.lng + 0.04,
        address: `${first.address}, ${first.city}`,
        mechanicCode: first.providerCode,
        mechanicName: first.businessName,
      });
    }
  }, [nearbyMechanics]);

  const toggleIssue = (val) => {
    setSelectedIssues((prev) =>
      prev.includes(val) ? (prev.length > 1 ? prev.filter((x) => x !== val) : prev) : [...prev, val]
    );
  };

  const handleSelectShop = (shop) => {
    setCustomDropoffText("");
    setDropoff({
      lat: shop.effectiveLocation?.lat ?? shop.homeLocation?.lat ?? pickup.lat + 0.05,
      lng: shop.effectiveLocation?.lng ?? shop.homeLocation?.lng ?? pickup.lng + 0.05,
      address: `${shop.address}, ${shop.city}`,
      mechanicCode: shop.providerCode,
      mechanicName: shop.businessName,
    });
  };

  const handleCustomDropoffChange = (val) => {
    setCustomDropoffText(val);
    if (val.trim()) {
      setDropoff({
        lat: Number((pickup.lat + 0.055).toFixed(5)),
        lng: Number((pickup.lng + 0.045).toFixed(5)),
        address: val.trim(),
        mechanicCode: "",
        mechanicName: val.trim(),
      });
    }
  };

  const handleSubmit = async () => {
    setErrorMsg("");
    if (!motoristName.trim() || motoristName.trim().length < 2) {
      setErrorMsg("Please enter your name so the tow driver knows who to ask for.");
      return;
    }
    if (!motoristPhone.trim() || motoristPhone.trim().length < 7) {
      setErrorMsg("Please enter a phone number so the tow driver can call you.");
      return;
    }
    if (!dropoff?.address || dropoff.address.trim().length < 3) {
      setErrorMsg("Please tap a nearby repair shop OR type where you want your car towed.");
      return;
    }

    const payload = {
      motoristName: motoristName.trim(),
      motoristPhone: motoristPhone.trim(),
      motoristEmail: motoristEmail.trim(),
      vehicle: {
        make,
        model: model || "Vehicle",
        year: Number(year),
        color,
        licensePlate: licensePlate.trim().toUpperCase(),
        drivetrain,
        notes: "",
      },
      issueType: selectedIssues[0] || "OTHER",
      issueTypes: selectedIssues,
      issueDescription: issueDescription.trim(),
      pickup: {
        lat: Number(pickup.lat),
        lng: Number(pickup.lng),
        address: pickup.address || `Live GPS (${pickup.lat.toFixed(4)}, ${pickup.lng.toFixed(4)})`,
        highwayNote: "",
      },
      dropoff: {
        lat: Number(dropoff.lat),
        lng: Number(dropoff.lng),
        address: dropoff.address,
        mechanicCode: dropoff.mechanicCode || "",
        mechanicName: dropoff.mechanicName || dropoff.address,
      },
      searchRadiusKm: Number(searchRadiusKm),
      hasFamilyWithKids,
      kidsCount: hasFamilyWithKids ? Number(kidsCount || 1) : 0,
      weatherCondition,
      roadsideCoverage: {
        provider: coverageProvider,
        membershipId: membershipId.trim(),
      },
    };

    try {
      await onSubmitSos(payload);
    } catch (err) {
      setErrorMsg(err.message || "Could not submit your help request. Please try again.");
    }
  };

  return (
    <Stack gap="lg">
      {/* Live Interactive Map right at the top */}
      <LiveRescueMap
        pickup={pickup}
        dropoff={dropoff}
        nearbyShops={nearbyMechanics}
        nearbyTrucks={nearbyTrucks}
        height={290}
        onSelectPickup={(lat, lng) =>
          setPickup({
            lat,
            lng,
            address: `Pinned GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
          })
        }
      />

      <Card withBorder radius="xl" p={{ base: "md", sm: "xl" }} shadow="sm">
        <Group justify="space-between" align="flex-start" mb="md" wrap="wrap">
          <Group gap="sm">
            <ThemeIcon size={44} radius="xl" color="red" variant="light">
              <IconMapPin size={24} />
            </ThemeIcon>
            <div>
              <Title order={3}>Step 1: Tell Us Where You Are & What Happened</Title>
              <Text size="sm" c="dimmed">
                Tap 4 easy choices below — nearby tow trucks will send you prices so you can pick or negotiate!
              </Text>
            </div>
          </Group>
          <Badge
            size="lg"
            color={gpsStatus === "locked" ? "teal" : "blue"}
            variant="light"
            leftSection="●"
          >
            {gpsStatus === "locked" ? "LIVE GPS LOCKED" : "READY FOR GPS"}
          </Badge>
        </Group>

        <Stack gap="lg">
          {/* 1A: Pickup GPS */}
          <Paper withBorder radius="lg" p="md" bg="gray.0">
            <Group justify="space-between" mb="xs" wrap="wrap">
              <Text fw={700} size="sm" tt="uppercase" c="dark">
                1A. Where Is Your Car Stuck Right Now?
              </Text>
              <Group gap="xs">
                <SegmentedControl
                  size="xs"
                  value={String(searchRadiusKm)}
                  onChange={(v) => setSearchRadiusKm(Number(v))}
                  data={[
                    { label: "50 km", value: "50" },
                    { label: "100 km", value: "100" },
                    { label: "200 km", value: "200" },
                  ]}
                />
                <Button
                  size="xs"
                  variant="light"
                  color="cyan"
                  radius="md"
                  leftSection={<IconCurrentLocation size={15} />}
                  onClick={onUseLiveGps}
                >
                  Use My Live GPS
                </Button>
              </Group>
            </Group>
            <TextInput
              size="md"
              radius="md"
              leftSection={<IconMapPin size={18} color="#e03131" />}
              value={pickup.address}
              onChange={(e) => setPickup({ ...pickup, address: e.target.value })}
              placeholder="e.g., Hwy 401 Westbound Exit 299 or Live GPS"
              description={`GPS Coordinates: ${pickup.lat.toFixed(5)}, ${pickup.lng.toFixed(5)} — You can also tap anywhere on the map above to move your pin.`}
            />
          </Paper>

          {/* 1B: Drop-off Shop */}
          <Paper withBorder radius="lg" p="md" bg="white">
            <Group justify="space-between" mb="sm" wrap="wrap">
              <Group gap="xs">
                <IconTool size={18} color="#1971c2" />
                <Text fw={700} size="sm" tt="uppercase">
                  1B. Where Should The Tow Truck Take Your Car?
                </Text>
              </Group>
              {dropoff?.mechanicName && (
                <Badge color="green" variant="light" size="md">
                  Selected: {dropoff.mechanicName}
                </Badge>
              )}
            </Group>

            <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="sm" mb="md">
              {nearbyMechanics.slice(0, 6).map((shop) => {
                const isSelected =
                  !customDropoffText && dropoff?.mechanicCode === shop.providerCode;
                return (
                  <Card
                    key={shop.providerCode}
                    withBorder
                    radius="md"
                    p="sm"
                    onClick={() => handleSelectShop(shop)}
                    style={{
                      cursor: "pointer",
                      borderWidth: isSelected ? 2 : 1,
                      borderColor: isSelected ? "#2b8a3e" : "#dee2e6",
                      background: isSelected ? "#ebfbee" : "#ffffff",
                      transition: "all 150ms ease",
                    }}
                  >
                    <Group justify="space-between" mb={6} wrap="nowrap">
                      <Badge
                        size="xs"
                        color={brandBadgeColor(shop.brandChain || shop.businessName)}
                        variant="filled"
                      >
                        {shop.brandChain || "Repair Shop"}
                      </Badge>
                      <Badge size="xs" color={isSelected ? "green" : "gray"} variant="light">
                        {shop.distanceKm != null ? `${shop.distanceKm} km` : "Nearby"}
                      </Badge>
                    </Group>
                    <Text fw={700} size="sm" lineClamp={2}>
                      {shop.businessName}
                    </Text>
                    <Text size="xs" c="dimmed" mt={2} lineClamp={1}>
                      {shop.address}, {shop.city}
                    </Text>
                    <Group justify="space-between" mt={8}>
                      <Text size="xs" c="dimmed">
                        {shop.is24Hours ? "🟢 Open 24/7" : "⭐ " + (shop.rating || 4.8)}
                      </Text>
                      {isSelected && (
                        <Badge size="xs" color="green" leftSection={<IconCheck size={11} />}>
                          Selected
                        </Badge>
                      )}
                    </Group>
                  </Card>
                );
              })}
            </SimpleGrid>

            <Divider label="OR TYPE ANY ADDRESS (HOME / DEALERSHIP / MECHANIC)" labelPosition="center" my="sm" />
            <TextInput
              size="md"
              radius="md"
              placeholder="Type any drop-off address (e.g., 120 Main St, Oakville or Home Driveway)"
              value={customDropoffText}
              onChange={(e) => handleCustomDropoffChange(e.target.value)}
            />
          </Paper>

          {/* 1C: What Happened (Kid-friendly visual buttons) */}
          <Paper withBorder radius="lg" p="md" bg="white">
            <Group justify="space-between" mb="sm">
              <Text fw={700} size="sm" tt="uppercase">
                1C. What Happened To Your Car? (Tap All That Apply)
              </Text>
              <Badge color="blue" variant="light">
                {selectedIssues.length} Selected
              </Badge>
            </Group>
            <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
              {ISSUE_OPTIONS.map((item) => {
                const active = selectedIssues.includes(item.value);
                return (
                  <Card
                    key={item.value}
                    withBorder
                    radius="lg"
                    p="sm"
                    onClick={() => toggleIssue(item.value)}
                    style={{
                      cursor: "pointer",
                      borderWidth: active ? 2 : 1,
                      borderColor: active ? "#1971c2" : "#e9ecef",
                      background: active ? "#e7f5ff" : "#fff",
                      textAlign: "center",
                      transition: "all 140ms ease",
                    }}
                  >
                    <Text fz={28} lh={1.1} mb={4}>
                      {item.emoji}
                    </Text>
                    <Text fw={700} size="sm">
                      {item.label}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {item.desc}
                    </Text>
                  </Card>
                );
              })}
            </SimpleGrid>
            <Textarea
              mt="sm"
              radius="md"
              minRows={2}
              placeholder="Optional note for tow driver (e.g., Front-right tire popped, parked on right shoulder with hazards on)"
              value={issueDescription}
              onChange={(e) => setIssueDescription(e.target.value)}
            />
          </Paper>

          {/* 1D: Car & Contact Details */}
          <Paper withBorder radius="lg" p="md" bg="white">
            <Group gap="xs" mb="sm">
              <IconCar size={18} color="#1971c2" />
              <Text fw={700} size="sm" tt="uppercase">
                1D. Your Car & Phone Number
              </Text>
            </Group>
            <Grid gutter="sm">
              <Grid.Col span={{ base: 6, sm: 3 }}>
                <Select
                  label="Year"
                  data={CAR_YEARS}
                  value={year}
                  onChange={(v) => v && setYear(v)}
                  searchable
                />
              </Grid.Col>
              <Grid.Col span={{ base: 6, sm: 3 }}>
                <Select
                  label="Car Make"
                  data={POPULAR_MAKES}
                  value={make}
                  onChange={(v) => {
                    if (!v) return;
                    setMake(v);
                    const nextModels = FALLBACK_MODELS_BY_MAKE[v] || ["Standard"];
                    setModel(nextModels[0]);
                  }}
                  searchable
                />
              </Grid.Col>
              <Grid.Col span={{ base: 6, sm: 3 }}>
                <Select
                  label="Car Model"
                  data={modelOptions}
                  value={model}
                  onChange={(v) => v && setModel(v)}
                  searchable
                  allowDeselect={false}
                />
              </Grid.Col>
              <Grid.Col span={{ base: 6, sm: 3 }}>
                <Select
                  label="Color"
                  data={CAR_COLORS}
                  value={color}
                  onChange={(v) => v && setColor(v)}
                />
              </Grid.Col>
              <Grid.Col span={{ base: 6, sm: 3 }}>
                <TextInput
                  label="License Plate"
                  value={licensePlate}
                  onChange={(e) => setLicensePlate(e.target.value)}
                  placeholder="ABC-123"
                />
              </Grid.Col>
              <Grid.Col span={{ base: 6, sm: 3 }}>
                <Select
                  label="Drive Type"
                  data={DRIVETRAIN_OPTIONS}
                  value={drivetrain}
                  onChange={(v) => v && setDrivetrain(v)}
                />
              </Grid.Col>
              <Grid.Col span={{ base: 12, sm: 3 }}>
                <TextInput
                  label="Your Name"
                  required
                  value={motoristName}
                  onChange={(e) => setMotoristName(e.target.value)}
                />
              </Grid.Col>
              <Grid.Col span={{ base: 12, sm: 3 }}>
                <TextInput
                  label="Your Phone"
                  required
                  leftSection={<IconPhone size={15} />}
                  value={motoristPhone}
                  onChange={(e) => setMotoristPhone(e.target.value)}
                />
              </Grid.Col>
            </Grid>

            <Divider my="md" />

            <Grid gutter="sm" align="flex-end">
              <Grid.Col span={{ base: 12, sm: 4 }}>
                <Select
                  label="Weather Right Now"
                  data={WEATHER_OPTIONS}
                  value={weatherCondition}
                  onChange={(v) => v && setWeatherCondition(v)}
                />
              </Grid.Col>
              <Grid.Col span={{ base: 12, sm: 4 }}>
                <Select
                  label="CAA / AAA / Credit Card Coverage"
                  leftSection={<IconShieldCheck size={15} />}
                  data={COVERAGE_OPTIONS.map((c) => ({ value: c.value, label: c.label }))}
                  value={coverageProvider}
                  onChange={(v) => v && setCoverageProvider(v)}
                />
              </Grid.Col>
              <Grid.Col span={{ base: 12, sm: 4 }}>
                {coverageProvider !== "NONE" ? (
                  <TextInput
                    label="Membership / Card Last 4"
                    placeholder="e.g., CAA-ON-8849201"
                    value={membershipId}
                    onChange={(e) => setMembershipId(e.target.value)}
                  />
                ) : (
                  <Group gap="sm" align="center" h={36}>
                    <Switch
                      label="Family / Kids in Car?"
                      checked={hasFamilyWithKids}
                      onChange={(e) => setHasFamilyWithKids(e.currentTarget.checked)}
                    />
                    {hasFamilyWithKids && (
                      <NumberInput
                        size="xs"
                        w={70}
                        min={1}
                        max={8}
                        value={kidsCount}
                        onChange={(v) => setKidsCount(Number(v || 1))}
                      />
                    )}
                  </Group>
                )}
              </Grid.Col>
            </Grid>
          </Paper>

          {errorMsg && (
            <Alert color="red" radius="md" title="Almost there!">
              {errorMsg}
            </Alert>
          )}

          {/* Giant unmistakable CTA button */}
          <Button
            size="xl"
            radius="xl"
            color="blue"
            fullWidth
            loading={submitting}
            rightSection={<IconArrowRight size={22} />}
            onClick={handleSubmit}
            style={{
              height: 60,
              fontSize: 18,
              boxShadow: "0 10px 24px rgba(25, 113, 194, 0.28)",
            }}
          >
            Ask Nearby Tow Trucks for Prices & Negotiate
          </Button>
        </Stack>
      </Card>
    </Stack>
  );
}
