import mongoose from "mongoose";

const negotiationEntrySchema = new mongoose.Schema(
  {
    actor: { type: String, enum: ["VENDOR", "MOTORIST"], required: true },
    action: {
      type: String,
      enum: ["INITIAL_BID", "COUNTER_OFFER", "PRICE_UPDATED", "ACCEPTED_DEAL", "DECLINED_COUNTER"],
      required: true,
    },
    amount: { type: Number, required: true },
    note: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const towBidSchema = new mongoose.Schema(
  {
    bidCode: { type: String, required: true, unique: true, index: true },
    sosCode: { type: String, required: true, index: true },
    providerCode: { type: String, required: true, index: true },
    providerName: { type: String, required: true },
    driverName: { type: String, required: true },
    driverPhone: { type: String, required: true },
    providerRating: { type: Number, default: 4.8 },
    truckType: { type: String, default: "Flatbed Tow Truck" },
    truckPlate: { type: String, default: "" },
    towStartLocation: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
      locationSource: { type: String, default: "HOME_BASE" },
    },
    distanceToPickupKm: { type: Number, required: true },
    initialBidPrice: { type: Number, default: null },
    bidPrice: { type: Number, required: true },
    etaMinutes: { type: Number, required: true },
    includesWinch: { type: Boolean, default: false },
    includesWarmCabSeats: { type: Number, default: 2 },
    acceptsCaaReimbursement: { type: Boolean, default: true },
    notes: { type: String, default: "" },
    negotiationStatus: {
      type: String,
      enum: ["NONE", "COUNTER_BY_MOTORIST", "COUNTER_BY_VENDOR", "AGREED", "DECLINED"],
      default: "NONE",
    },
    pendingCounterPrice: { type: Number, default: null },
    pendingCounterBy: { type: String, enum: ["MOTORIST", "VENDOR", null], default: null },
    pendingCounterNote: { type: String, default: "" },
    negotiationHistory: { type: [negotiationEntrySchema], default: [] },
    status: {
      type: String,
      enum: ["PENDING", "ACCEPTED", "NOT_SELECTED", "WITHDRAWN"],
      default: "PENDING",
      index: true,
    },
  },
  { timestamps: true }
);

export const TowBidModel =
  mongoose.models.HwyTowBid || mongoose.model("HwyTowBid", towBidSchema, "hwy_tow_bids");
