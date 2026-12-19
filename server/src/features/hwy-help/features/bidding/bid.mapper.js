export function mapBidToDto(doc) {
  const b = typeof doc.toObject === "function" ? doc.toObject() : doc;
  const initialBidPrice = Number(b.initialBidPrice ?? b.bidPrice);
  const currentPrice = Number(b.bidPrice);
  const negotiatedSavings = Number(Math.max(0, initialBidPrice - currentPrice).toFixed(2));
  return {
    id: String(b._id),
    bidCode: b.bidCode,
    sosCode: b.sosCode,
    providerCode: b.providerCode,
    providerName: b.providerName,
    driverName: b.driverName,
    driverPhone: b.driverPhone,
    providerRating: Number(b.providerRating || 4.8),
    truckType: b.truckType,
    truckPlate: b.truckPlate || "",
    towStartLocation: b.towStartLocation,
    distanceToPickupKm: Number(b.distanceToPickupKm || 0),
    initialBidPrice,
    bidPrice: currentPrice,
    negotiatedSavings,
    etaMinutes: Number(b.etaMinutes),
    includesWinch: Boolean(b.includesWinch),
    includesWarmCabSeats: Number(b.includesWarmCabSeats || 2),
    acceptsCaaReimbursement: Boolean(b.acceptsCaaReimbursement),
    notes: b.notes || "",
    negotiationStatus: b.negotiationStatus || "NONE",
    pendingCounterPrice:
      b.pendingCounterPrice !== null && b.pendingCounterPrice !== undefined
        ? Number(b.pendingCounterPrice)
        : null,
    pendingCounterBy: b.pendingCounterBy || null,
    pendingCounterNote: b.pendingCounterNote || "",
    negotiationHistory: Array.isArray(b.negotiationHistory) ? b.negotiationHistory : [],
    status: b.status,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  };
}
