import { z } from "zod";

export const submitBidSchema = z.object({
  sosCode: z.string().min(4).max(40),
  providerCode: z.string().min(4).max(40),
  bidPrice: z.coerce.number().min(20).max(5000),
  etaMinutes: z.coerce.number().int().min(3).max(360).optional(),
  includesWinch: z.boolean().default(false),
  includesWarmCabSeats: z.coerce.number().int().min(0).max(6).default(2),
  acceptsCaaReimbursement: z.boolean().default(true),
  notes: z.string().max(400).default(""),
});

export const counterBidSchema = z.object({
  actor: z.enum(["MOTORIST", "VENDOR"]).default("MOTORIST"),
  proposedPrice: z.coerce.number().min(20).max(5000),
  note: z.string().max(300).default(""),
});

export const respondCounterSchema = z.object({
  actor: z.enum(["VENDOR", "MOTORIST"]).default("VENDOR"),
  decision: z.enum(["ACCEPT", "COUNTER", "DECLINE"]),
  counterPrice: z.coerce.number().min(20).max(5000).optional(),
  note: z.string().max(300).default(""),
});

export const updateBidPriceSchema = z.object({
  bidPrice: z.coerce.number().min(20).max(5000),
  etaMinutes: z.coerce.number().int().min(3).max(360).optional(),
  note: z.string().max(300).default(""),
});
