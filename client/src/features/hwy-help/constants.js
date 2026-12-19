export const DEFAULT_GPS = {
  lat: 43.5582,
  lng: -80.1375,
  address: "Hwy 7 near Rockwood / Guelph, ON",
};

export const ISSUE_OPTIONS = [
  {
    value: "FLAT_TIRE",
    label: "Flat Tire",
    emoji: "🛞",
    desc: "Blowout or punctured tire",
    color: "orange",
  },
  {
    value: "DEAD_BATTERY",
    label: "Dead Battery",
    emoji: "🔋",
    desc: "Car won't crank / needs jump",
    color: "yellow",
  },
  {
    value: "ENGINE_FAILURE",
    label: "Engine Stopped",
    emoji: "⚙️",
    desc: "Won't start or stalled",
    color: "red",
  },
  {
    value: "SNOW_DITCH_WINCH",
    label: "Stuck in Ditch",
    emoji: "❄️",
    desc: "Needs winch pull-out",
    color: "cyan",
  },
  {
    value: "OUT_OF_FUEL",
    label: "Out of Gas",
    emoji: "⛽",
    desc: "Need emergency fuel",
    color: "teal",
  },
  {
    value: "OVERHEATING",
    label: "Overheating",
    emoji: "🌡️",
    desc: "Steam or coolant leak",
    color: "pink",
  },
  {
    value: "ACCIDENT_TOW",
    label: "Accident Tow",
    emoji: "🚨",
    desc: "Flatbed tow needed",
    color: "red",
  },
  {
    value: "LOCKOUT",
    label: "Locked Out",
    emoji: "🔑",
    desc: "Keys locked inside car",
    color: "indigo",
  },
];

export const WEATHER_OPTIONS = [
  { value: "CLEAR", label: "☀️ Clear / Dry" },
  { value: "RAIN_FOG", label: "🌧️ Rain / Fog" },
  { value: "SNOW_WINDY", label: "🌨️ Snow & Windy" },
  { value: "BLIZZARD_BLACK_ICE", label: "🧊 Blizzard / Black Ice" },
];

export const COVERAGE_OPTIONS = [
  { value: "NONE", label: "No Membership (Pay Direct)", cap: 0 },
  { value: "CAA", label: "CAA Membership (Est. up to $175 back)", cap: 175 },
  { value: "AAA", label: "AAA Membership (Est. up to $175 back)", cap: 175 },
  { value: "VISA_INFINITE", label: "Visa Infinite Roadside (up to $125)", cap: 125 },
  { value: "MASTERCARD_WORLD_ELITE", label: "Mastercard World Elite (up to $125)", cap: 125 },
  { value: "AMEX_PLATINUM", label: "Amex Platinum Roadside (up to $150)", cap: 150 },
  { value: "CANADIAN_TIRE_TRIANGLE", label: "Canadian Tire Triangle (up to $150)", cap: 150 },
];

export const PAYMENT_METHODS = [
  {
    value: "CREDIT_CARD",
    label: "Credit Card",
    sub: "Visa, Mastercard, Amex",
    emoji: "💳",
    needsCard: true,
  },
  {
    value: "DEBIT_VISA",
    label: "Visa / Interac Debit",
    sub: "Instant bank debit",
    emoji: "🏦",
    needsCard: true,
  },
  {
    value: "APPLE_PAY",
    label: "Apple Pay",
    sub: "1-tap express pay",
    emoji: "🍎",
    needsCard: false,
  },
  {
    value: "GOOGLE_PAY",
    label: "Google Pay",
    sub: "Fast digital wallet",
    emoji: "🤖",
    needsCard: false,
  },
  {
    value: "INTERAC_ETRANSFER",
    label: "Interac e-Transfer",
    sub: "Auto-deposit verified",
    emoji: "⚡",
    needsCard: false,
  },
  {
    value: "CASH_TO_DRIVER",
    label: "Cash to Driver",
    sub: "Pay driver in person",
    emoji: "💵",
    needsCard: false,
  },
  {
    value: "CAA_DIRECT_CLAIM",
    label: "CAA / AAA Claim",
    sub: "Auto reimbursement receipt",
    emoji: "🛡️",
    needsCard: false,
  },
];

export const TAX_REGIONS = [
  { value: "ON", label: "Ontario — HST 13%", rate: 0.13, currency: "CAD" },
  { value: "BC", label: "British Columbia — GST 5%", rate: 0.05, currency: "CAD" },
  { value: "AB", label: "Alberta — GST 5%", rate: 0.05, currency: "CAD" },
  { value: "QC", label: "Quebec — GST+QST 14.98%", rate: 0.14975, currency: "CAD" },
  { value: "NS", label: "Nova Scotia — HST 15%", rate: 0.15, currency: "CAD" },
  { value: "NB", label: "New Brunswick — HST 15%", rate: 0.15, currency: "CAD" },
  { value: "US", label: "United States — Sales Tax 8%", rate: 0.08, currency: "USD" },
];

export const POPULAR_MAKES = [
  "Honda",
  "Toyota",
  "Ford",
  "Chevrolet",
  "Hyundai",
  "Kia",
  "Nissan",
  "Mazda",
  "Subaru",
  "Volkswagen",
  "BMW",
  "Mercedes-Benz",
  "Audi",
  "Lexus",
  "Jeep",
  "Dodge",
  "RAM",
  "GMC",
  "Tesla",
  "Volvo",
];

export const FALLBACK_MODELS_BY_MAKE = {
  Honda: ["CR-V", "Civic", "Accord", "HR-V", "Odyssey", "Pilot"],
  Toyota: ["RAV4", "Corolla", "Camry", "Highlander", "Sienna", "Tacoma"],
  Ford: ["F-150", "Escape", "Explorer", "Edge", "Bronco", "Mustang"],
  Chevrolet: ["Equinox", "Silverado", "Malibu", "Traverse", "Trax"],
  Hyundai: ["Tucson", "Elantra", "Santa Fe", "Kona", "Palisade"],
  Kia: ["Sportage", "Forte", "Sorento", "Seltos", "Telluride"],
  Nissan: ["Rogue", "Sentra", "Altima", "Pathfinder", "Murano"],
  Mazda: ["CX-5", "Mazda3", "CX-30", "CX-50", "CX-90"],
  Subaru: ["Outback", "Forester", "Crosstrek", "Impreza"],
  Tesla: ["Model 3", "Model Y", "Model S", "Model X"],
};

export const CAR_COLORS = [
  "Pearl White",
  "Silver",
  "Black",
  "Dark Gray",
  "Blue",
  "Red",
  "Green",
  "Beige / Gold",
  "Orange",
  "Brown",
];

export const CAR_YEARS = Array.from({ length: 30 }, (_, i) => String(2026 - i));

export const DRIVETRAIN_OPTIONS = [
  { value: "AWD", label: "AWD (All-Wheel Drive)" },
  { value: "FWD", label: "FWD (Front-Wheel Drive)" },
  { value: "RWD", label: "RWD (Rear-Wheel Drive)" },
  { value: "4WD", label: "4WD / 4x4 Truck" },
  { value: "EV", label: "Electric Vehicle (Flatbed)" },
];

export function formatMoney(val, currency = "CAD") {
  const num = Number(val || 0);
  const symbol = currency === "USD" ? "US$" : "$";
  return `${symbol}${num.toFixed(2)}`;
}

export function formatShortMoney(val) {
  const num = Number(val || 0);
  return `$${Number.isInteger(num) ? num : num.toFixed(2)}`;
}

export function formatDateTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return String(iso);
  }
}

export function statusMeta(status) {
  switch (status) {
    case "OPEN_FOR_BIDS":
      return { label: "Getting Bids & Negotiating", color: "blue", emoji: "💬" };
    case "EN_ROUTE_TO_PICKUP":
      return { label: "Tow Truck On The Way!", color: "green", emoji: "🚛" };
    case "ARRIVED_AT_VEHICLE":
      return { label: "Driver Arrived at Your Car", color: "teal", emoji: "📍" };
    case "TOWING_TO_DROPOFF":
      return { label: "Towing Car to Shop", color: "indigo", emoji: "🔧" };
    case "COMPLETED":
      return { label: "Safely Completed", color: "emerald", emoji: "🎉" };
    case "CANCELLED":
      return { label: "Cancelled", color: "gray", emoji: "❌" };
    default:
      return { label: status || "Active", color: "blue", emoji: "🚗" };
  }
}

export function playAlertChime(type = "info") {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = type === "success" ? [523.25, 659.25, 783.99] : [587.33, 880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.11, ctx.currentTime + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.11 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.11);
      osc.stop(ctx.currentTime + i * 0.11 + 0.24);
    });
  } catch {
    // Ignore autoplay restrictions gracefully
  }
}
