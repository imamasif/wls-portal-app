const API_BASE = "/api/hwy-help";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.message || data?.error || `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

export const hwyHelpApi = {
  // Providers & Nearby Mechanics / Tow Trucks
  getNearbyProviders({ lat, lng, radiusKm = 100, type = "ALL", weather = "CLEAR" }) {
    const q = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
      radiusKm: String(radiusKm),
      type,
      weather,
    });
    return request(`/providers/nearby?${q.toString()}`);
  },

  listProviders() {
    return request("/providers");
  },

  updateProviderLiveGps(providerCode, body) {
    return request(`/providers/${encodeURIComponent(providerCode)}/live-gps`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },

  // Safety Resources
  getNearbySafety({ lat, lng, radiusKm = 100 }) {
    const q = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
      radiusKm: String(radiusKm),
    });
    return request(`/safety/nearby?${q.toString()}`);
  },

  // SOS Requests & Tracking
  createSos(payload) {
    return request("/sos", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  listSos(params = {}) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
    });
    const qs = q.toString();
    return request(`/sos${qs ? `?${qs}` : ""}`);
  },

  getSosDetail(sosCode) {
    return request(`/sos/${encodeURIComponent(sosCode)}`);
  },

  getSosTracking(sosCode) {
    return request(`/sos/${encodeURIComponent(sosCode)}/tracking`);
  },

  stepTracking(sosCode, stepFraction = 0.25) {
    return request(`/sos/${encodeURIComponent(sosCode)}/tracking/step`, {
      method: "POST",
      body: JSON.stringify({ stepFraction }),
    });
  },

  updateTrackingLocation(sosCode, payload) {
    return request(`/sos/${encodeURIComponent(sosCode)}/tracking/location`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  driverAcknowledge(sosCode) {
    return request(`/sos/${encodeURIComponent(sosCode)}/driver-acknowledge`, {
      method: "POST",
      body: JSON.stringify({}),
    });
  },

  completeSos(sosCode) {
    return request(`/sos/${encodeURIComponent(sosCode)}/complete`, {
      method: "POST",
      body: JSON.stringify({}),
    });
  },

  getHistory(params = {}) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
    });
    const qs = q.toString();
    return request(`/sos/history${qs ? `?${qs}` : ""}`);
  },

  // Bidding & Two-Way Negotiation
  listBidsBySos(sosCode) {
    return request(`/bids/sos/${encodeURIComponent(sosCode)}`);
  },

  requestNearbyOffers(sosCode) {
    return request(`/bids/sos/${encodeURIComponent(sosCode)}/request-offers`, {
      method: "POST",
      body: JSON.stringify({}),
    });
  },

  submitBid(payload) {
    return request("/bids", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  commitBid(bidCode) {
    return request(`/bids/${encodeURIComponent(bidCode)}/commit`, {
      method: "POST",
      body: JSON.stringify({}),
    });
  },

  proposeCounter(bidCode, payload) {
    return request(`/bids/${encodeURIComponent(bidCode)}/counter`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  respondCounter(bidCode, payload) {
    return request(`/bids/${encodeURIComponent(bidCode)}/respond-counter`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateBidPrice(bidCode, payload) {
    return request(`/bids/${encodeURIComponent(bidCode)}/price`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  // Tow Dispatch Portal Feed & Alerts
  getTowFeed(providerCode, radiusKm = 200) {
    return request(
      `/dispatch/tow-feed/${encodeURIComponent(providerCode)}?radiusKm=${encodeURIComponent(radiusKm)}`
    );
  },

  markAlertRead(alertCode) {
    return request(`/dispatch/alerts/${encodeURIComponent(alertCode)}/read`, {
      method: "PATCH",
    });
  },

  // Payments & Receipts
  checkoutPayment(payload) {
    return request("/payments/checkout", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getPaymentBySos(sosCode) {
    return request(`/payments/sos/${encodeURIComponent(sosCode)}`);
  },

  listPayments() {
    return request("/payments");
  },

  // Reviews
  createReview(payload) {
    return request("/reviews", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  listReviews(params = {}) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) q.set(k, String(v));
    });
    const qs = q.toString();
    return request(`/reviews${qs ? `?${qs}` : ""}`);
  },

  // Live NHTSA Car Models lookup (with graceful fallback)
  async fetchModelsForMake(make, year) {
    try {
      const url = `https://vpic.nhtsa.dot.gov/api/vehicles/GetModelsForMakeYear/make/${encodeURIComponent(
        make
      )}/modelyear/${encodeURIComponent(year)}?format=json`;
      const res = await fetch(url);
      if (!res.ok) return [];
      const data = await res.json();
      const names = (data?.Results || [])
        .map((r) => r.Model_Name)
        .filter(Boolean);
      return Array.from(new Set(names)).sort();
    } catch {
      return [];
    }
  },
};
