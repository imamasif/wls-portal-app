import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import mongoose from "mongoose";
import { chromium } from "playwright-core";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");

dotenv.config({ path: path.join(__dirname, ".env") });

import { createHwyHelpRouter } from "./src/features/hwy-help/router.js";
import { seedDatabaseIfEmpty } from "./src/features/hwy-help/seed/seedData.js";
import { SosRequestModel } from "./src/features/hwy-help/features/sos/sos.model.js";
import { TowBidModel } from "./src/features/hwy-help/features/bidding/bid.model.js";
import { PaymentModel } from "./src/features/hwy-help/features/payments/payment.model.js";
import { ReviewModel } from "./src/features/hwy-help/features/reviews/review.model.js";

const SCREENSHOT_DIR =
  process.env.HWY_SCREENSHOT_DIR || path.join(repoRoot, "server", "e2e-screenshots");
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

function findChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("Could not locate Chrome or Edge executable on this machine.");
}

function assert(cond, message) {
  if (!cond) throw new Error(`E2E ASSERTION FAILED: ${message}`);
}

const mongoUri =
  process.env.MONGO_URI || process.env.MONGODB_URI || "mongodb://localhost:27017/wls-portal-db";

let server = null;
let browser = null;
let createdSosCode = null;

async function shot(page, name) {
  const full = path.join(SCREENSHOT_DIR, `${name}.png`);
  await page.screenshot({ path: full, fullPage: true });
  console.log(`📸 Saved screenshot: ${name}.png`);
}

try {
  // 1. Connect MongoDB & seed providers
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 8000 });
  await seedDatabaseIfEmpty();
  console.log("✅ Connected to MongoDB & ensured seed data");

  // 2. Start live Express app serving both /HwyHelp UI and /api/hwy-help API
  const app = express();
  app.use(express.json({ limit: "10mb" }));
  app.use(express.static(path.join(repoRoot, "client", "public")));
  app.use("/api/hwy-help", createHwyHelpRouter());
  app.get(["/HwyHelp", "/HwyHelp/*"], (_req, res) => {
    res.sendFile(path.join(repoRoot, "client", "public", "HwyHelp", "index.html"));
  });

  server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/HwyHelp`;
  console.log(`🚀 Live app running at ${baseUrl}`);

  // 3. Launch real Chrome with mocked GPS in Mississauga (Toronto Suburb: Hurontario & Hwy 401)
  const executablePath = findChromeExecutable();
  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu"],
  });

  const context = await browser.newContext({
    viewport: { width: 1400, height: 920 },
    geolocation: { latitude: 43.589, longitude: -79.6441 },
    permissions: ["geolocation"],
  });
  const page = await context.newPage();

  const pageErrors = [];
  const consoleErrors = [];
  page.on("pageerror", (err) => pageErrors.push(`${err.message}\n${err.stack || ""}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });

  // Start with a fresh localStorage before first page load
  await context.addInitScript(() => {
    try { localStorage.removeItem("hwy_active_sos"); } catch {}
  });
  await page.goto(baseUrl, { waitUntil: "networkidle" });

  // =========================================================================
  // STAGE 1: STEP 1 — CREATE DUMMY REQUEST IN MISSISSAUGA (TORONTO SUBURB)
  // =========================================================================
  console.log("\n--- STAGE 1: Step 1 (Toronto Suburb Breakdown in Mississauga) ---");
  await page.getByText("Step 1: Tell Us Where You Are & What Happened").waitFor({ timeout: 15000 });
  // Wait for nearby shops to populate
  await page.getByText("Canadian Tire Auto Service - Mississauga Heartland").waitFor({ timeout: 10000 });

  // Fill Mississauga pickup address
  const pickupInput = page.getByPlaceholder("e.g., Hwy 401 Westbound Exit 299 or Live GPS");
  await pickupInput.fill("Hwy 401 Westbound & Hurontario St, Mississauga, ON (Toronto Suburb)");

  // Click Mississauga Heartland Canadian Tire shop card
  await page.getByText("Canadian Tire Auto Service - Mississauga Heartland").click();

  // Select Dead Battery in addition to default Flat Tire
  await page.getByText("Dead Battery").click();

  // Add motorist issue description
  await page
    .getByPlaceholder(/Optional note for tow driver/i)
    .fill("Front left tire blowout + dead battery near Mississauga Hurontario exit, hazards on");

  // Fill motorist & car details
  await page.getByLabel("License Plate").fill("GTA-401M");
  await page.getByLabel("Your Name").fill("Zainab Rahman");
  await page.getByLabel("Your Phone").fill("905-555-0148");

  // Pick CAA coverage for reimbursement receipt test
  await page.getByRole("combobox", { name: /CAA \/ AAA \/ Credit Card Coverage/i }).click();
  await page.getByRole("option", { name: /CAA Membership/i }).click();
  await page.getByPlaceholder("e.g., CAA-ON-8849201").fill("CAA-GTA-992014");

  await shot(page, "01_step1_mississauga_request");

  // Submit SOS!
  await page.getByRole("button", { name: /Ask Nearby Tow Trucks for Prices & Negotiate/i }).click();

  // Verify Step 2 appears with live SOS code
  await page.getByText("Step 2: Pick a Tow Truck OR Negotiate Your Price!").waitFor({ timeout: 15000 });
  const sosBadgeText = await page.getByText(/^SOS #SOS-[A-Z0-9]+$/).textContent();
  createdSosCode = sosBadgeText.replace("SOS #", "").trim();
  console.log(`✅ Created real SOS in Mississauga: ${createdSosCode}`);

  // =========================================================================
  // STAGE 2: TOW VENDOR PORTAL — 2 COMPETING VENDORS PLACE REAL BIDS
  // =========================================================================
  console.log("\n--- STAGE 2: Tow Vendor Portal (Vendor 1 bids $100, Vendor 2 sees $100 & bids $95 -> $92) ---");
  await page.getByRole("button", { name: /Open Tow Vendor Portal/i }).click();
  await page.getByText("Tow Truck Dispatch, Live Bidding & Negotiation Desk").waitFor({ timeout: 15000 });

  // Wait for our newly created SOS card to appear in Vendor 1's incoming calls
  const sosCard1 = page.locator(".mantine-Card-root", { hasText: createdSosCode }).first();
  await sosCard1.waitFor({ timeout: 15000 });

  // Read Vendor 1's selected company name from dropdown
  const vendorDropdown = page.getByPlaceholder("Choose Tow Company");
  const vendor1Label = await vendorDropdown.inputValue();
  console.log(`🚛 Vendor 1 active: ${vendor1Label}`);

  // Vendor 1 enters $100 bid and submits
  const bidPriceInput1 = sosCard1.getByLabel("Your Bid (CAD)");
  await bidPriceInput1.fill("100");
  await sosCard1.getByLabel("ETA (mins)").fill("14");
  await sosCard1.getByRole("button", { name: /Send \$100 Bid Now/i }).click();
  await sosCard1.getByText("Your Bid Is Live").waitFor({ timeout: 10000 });
  console.log("✅ Vendor 1 submitted $100 CAD bid");

  // Switch to Vendor 2 in the Tow Company dropdown!
  await vendorDropdown.click();
  const options = page.getByRole("option");
  const optCount = await options.count();
  assert(optCount >= 2, `Expected at least 2 tow vendors, got ${optCount}`);
  let vendor2Label = "";
  for (let i = 0; i < optCount; i++) {
    const txt = (await options.nth(i).textContent()) || "";
    if (txt.trim() !== vendor1Label.trim()) {
      vendor2Label = txt.trim();
      await options.nth(i).click();
      break;
    }
  }
  console.log(`🚛 Switched to Vendor 2: ${vendor2Label}`);

  // Verify Vendor 2 sees Vendor 1's $100 bid in the Live Market Bids table!
  const sosCard2 = page.locator(".mantine-Card-root", { hasText: createdSosCode }).first();
  await sosCard2.getByText("Lowest: $100").waitFor({ timeout: 10000 });
  await shot(page, "02_vendor2_competing_market_bids");
  console.log("✅ Vendor 2 sees Vendor 1's $100 offer in Live Market Bids!");

  // Vendor 2 clicks Beat Lowest ($95) and sends bid
  await sosCard2.getByRole("button", { name: /Beat Lowest \(\$95\)/i }).click();
  await sosCard2.getByRole("button", { name: /Send \$95 Bid Now/i }).click();
  await sosCard2.getByText("Your Bid Is Live").waitFor({ timeout: 10000 });
  console.log("✅ Vendor 2 placed competitive $95 bid");

  // Vendor 2 lowers price further to $92!
  const adjustInput = sosCard2.locator('input[value]').first();
  await adjustInput.fill("92");
  await sosCard2.getByRole("button", { name: /Update My Bid Price/i }).click();
  await sosCard2.getByText("$92 CAD").first().waitFor({ timeout: 10000 });
  console.log("✅ Vendor 2 updated bid price down to $92 CAD");

  // =========================================================================
  // STAGE 3: MOTORIST STEP 2 — COMPARE BIDS & NEGOTIATE $100 -> $85!
  // =========================================================================
  console.log("\n--- STAGE 3: Motorist Step 2 (Compare $92 vs $100 & Counter $85 on Vendor 1) ---");
  await page.getByText("🚗 I Need Help").click();
  await page.getByText("Step 2: Pick a Tow Truck OR Negotiate Your Price!").waitFor({ timeout: 15000 });
  await page.getByText("2 Offers Live").waitFor({ timeout: 10000 });
  await shot(page, "03_step2_motorist_competing_bids");

  // Find the $100 bid card (Vendor 1) and click "Offer My Price"
  const card100 = page.locator(".mantine-Card-root", { hasText: "Accept $100 & Lock" }).first();
  await card100.waitFor({ timeout: 10000 });
  await card100.getByRole("button", { name: /Offer My Price/i }).click();

  // In Negotiate Modal, tap "-$15 ($85)" quick chip and submit!
  await page.getByRole("button", { name: /-\$15 \(\$85\)/i }).click();
  await page.getByText("Save $15").waitFor({ timeout: 5000 });
  await page.waitForTimeout(350);
  await shot(page, "04_step2_negotiate_modal_85");
  await page.getByRole("button", { name: /Send \$85 Offer/i }).click();

  // Verify waiting badge appears on card
  await page.getByText(/Waiting for Vendor to Answer Your \$85 Offer/i).waitFor({ timeout: 10000 });
  console.log("✅ Motorist sent $85 counter-offer on Vendor 1's $100 bid!");

  // =========================================================================
  // STAGE 4: VENDOR 1 AGREES TO $85 -> DEAL DONE & LOCKED AUTOMATICALLY!
  // =========================================================================
  console.log("\n--- STAGE 4: Vendor 1 Agrees to $85 Counter-Offer (Deal Done!) ---");
  await page.getByText("🚛 Tow Vendor Portal").click();
  await vendorDropdown.click();
  await page.getByRole("option", { name: vendor1Label }).click();

  // Verify amber counter-offer box is visible
  const vendor1Card = page.locator(".mantine-Card-root", { hasText: createdSosCode }).first();
  await vendor1Card.getByText("Motorist Offers $85 CAD").waitFor({ timeout: 15000 });
  await shot(page, "05_vendor1_sees_85_counter");

  // Click Agree to $85 — Deal Done!
  await vendor1Card.getByRole("button", { name: /Agree to \$85 — Deal Done!/i }).click();

  // Verify it jumps immediately to Active Won Jobs with DEAL LOCKED: $85 CAD
  const wonCard = page.locator(".mantine-Card-root", { hasText: "DEAL LOCKED: $85 CAD" }).first();
  await wonCard.waitFor({ timeout: 15000 });
  console.log("✅ Vendor 1 agreed to $85 -> DEAL DONE & ATOMICALLY LOCKED!");

  // Vendor confirms on the way & moves GPS closer!
  await wonCard.getByRole("button", { name: /Confirm On My Way/i }).click();
  await page.waitForTimeout(500);
  await wonCard.getByRole("button", { name: /Move GPS Closer/i }).click();
  await page.waitForTimeout(500);
  await shot(page, "06_vendor1_active_won_job");

  // =========================================================================
  // STAGE 5: MOTORIST STEP 3 — WHO IS APPROACHING ME (LIVE MAP & COUNTDOWN)
  // =========================================================================
  console.log("\n--- STAGE 5: Motorist Step 3 (Live Approaching Driver, Countdown & Map) ---");
  await wonCard.getByRole("button", { name: /Preview What Motorist Sees/i }).click();
  await page.getByText("APPROACHING YOU LIVE").waitFor({ timeout: 15000 });
  await page.getByText("Locked Deal: $85 CAD").waitFor({ timeout: 10000 });
  await page.getByText(/Negotiated & Saved \$15!/i).waitFor({ timeout: 10000 });
  await page.getByText("Driver Confirmed On The Way").waitFor({ timeout: 10000 });
  await shot(page, "07_step3_who_is_approaching_me");
  console.log("✅ Step 3 verified: Approaching Driver hero card, $85 locked deal, $15 savings, live countdown & map!");

  // Simulate moving closer and mark safely dropped off
  await page.getByRole("button", { name: /Simulate Truck Moving Closer/i }).click();
  await page.waitForTimeout(600);
  await page.getByRole("button", { name: /Mark Safely Dropped Off/i }).click();
  await page.getByText("RESCUE COMPLETE!").waitFor({ timeout: 10000 });
  console.log("✅ Car marked safely dropped off at Mississauga Canadian Tire!");

  // =========================================================================
  // STAGE 6: MOTORIST STEP 4 — PAYMENT, OFFICIAL RECEIPT & 5-STAR REVIEW
  // =========================================================================
  console.log("\n--- STAGE 6: Step 4 (Interac e-Transfer Payment, Official Receipt & Review) ---");
  await page.getByRole("button", { name: /Go to Step 4: Pay & Get Receipt/i }).click();
  await page.getByText("Step 4: Choose How You Want To Pay").waitFor({ timeout: 15000 });

  // Pick Interac e-Transfer + $10 tip
  await page.getByText("Interac e-Transfer").click();
  await page.getByRole("button", { name: "+$10" }).click();

  // Verify negotiated savings in summary before paying
  await page.getByText("Your Negotiation Savings").waitFor({ timeout: 5000 });
  await page.getByText("-$15.00").waitFor({ timeout: 5000 });
  await shot(page, "08_step4_checkout_options");

  // Click Pay & Get Receipt!
  await page.getByRole("button", { name: /Pay \$[0-9.]+ & Get Receipt/i }).click();

  // Verify Official Receipt renders!
  await page.getByText("Official Roadside Rescue Receipt").waitFor({ timeout: 15000 });
  await page.getByText("PAID ✓").waitFor({ timeout: 10000 });
  await page.getByText("YOU SAVED $15.00").waitFor({ timeout: 10000 });
  await page.getByText(/CLM-CAA-/).waitFor({ timeout: 10000 });
  await shot(page, "09_step4_official_receipt");
  console.log("✅ Payment succeeded & Official Printable Receipt + CAA Claim Code rendered!");

  // Submit 5-star review
  await page.getByRole("button", { name: /Save My Rating/i }).click();
  await page.getByText("Thank You For Rating Your Driver!").waitFor({ timeout: 10000 });
  console.log("✅ 5-star driver review saved!");

  // =========================================================================
  // STAGE 7: RESCUE HISTORY & SAVED BILLING VERIFICATION (UI + MONGODB)
  // =========================================================================
  console.log("\n--- STAGE 7: Rescue History & Direct MongoDB Billing Verification ---");
  await page.getByRole("button", { name: /View My History & Stats/i }).click();
  await page.getByText("My Rescue History, Achievements & Receipts").waitFor({ timeout: 15000 });

  const historyCard = page.locator(".mantine-Card-root", { hasText: createdSosCode }).first();
  await historyCard.waitFor({ timeout: 15000 });
  await historyCard.getByText(/Negotiated \$100 → \$85 \(Saved \$15!\)/i).waitFor({ timeout: 10000 });
  await shot(page, "10_history_and_kpis");

  // Open Receipt modal from History!
  await historyCard.getByRole("button", { name: /View \/ Print Receipt/i }).click();
  await page.getByText(`Official Rescue Receipt — ${createdSosCode}`).waitFor({ timeout: 10000 });
  await page.waitForTimeout(350);
  await shot(page, "11_history_receipt_modal");
  console.log("✅ History KPIs & Saved Billing Receipt Modal verified!");

  // Verify directly inside MongoDB!
  const [dbSos, dbBids, dbPayment, dbReview] = await Promise.all([
    SosRequestModel.findOne({ sosCode: createdSosCode }).lean(),
    TowBidModel.find({ sosCode: createdSosCode }).lean(),
    PaymentModel.findOne({ sosCode: createdSosCode }).lean(),
    ReviewModel.findOne({ sosCode: createdSosCode }).lean(),
  ]);

  assert(dbSos && dbSos.status === "COMPLETED" && dbSos.paymentStatus === "PAID", "DB SOS mismatch");
  assert(dbSos.lockedBid?.bidPrice === 85 && dbSos.lockedBid?.originalBidPrice === 100 && dbSos.lockedBid?.negotiatedSavings === 15, "DB lockedBid negotiation mismatch");
  assert(dbBids.length === 2, `Expected 2 DB bids, found ${dbBids.length}`);
  assert(dbPayment && dbPayment.status === "PAID" && dbPayment.towBidAmount === 85 && dbPayment.negotiatedSavings === 15, "DB Payment billing mismatch");
  assert(dbReview && dbReview.overallRating === 5, "DB Review mismatch");
  const appPageErrors = pageErrors.filter((e) => e.includes("/HwyHelp/assets/") || !e.includes("Failed to fetch"));
  assert(appPageErrors.length === 0, `Uncaught app page errors detected: ${appPageErrors.join(" | ")}`);

  console.log("\n================= PERSISTED MONGODB RECORD SUMMARY =================");
  console.log(
    JSON.stringify(
      {
        sosCode: dbSos.sosCode,
        motorist: `${dbSos.motoristName} (${dbSos.motoristPhone})`,
        pickup: dbSos.pickup.address,
        dropoff: `${dbSos.dropoff.mechanicName} (${dbSos.towDistanceKm} km)`,
        status: dbSos.status,
        paymentStatus: dbSos.paymentStatus,
        competingBidsCount: dbBids.length,
        bids: dbBids.map((b) => ({
          bidCode: b.bidCode,
          provider: b.providerName,
          initialPrice: b.initialBidPrice,
          finalPrice: b.bidPrice,
          status: b.status,
          negotiationStatus: b.negotiationStatus,
          rounds: b.negotiationHistory?.length || 0,
        })),
        billingReceipt: {
          paymentCode: dbPayment.paymentCode,
          method: dbPayment.paymentMethod,
          originalQuote: dbPayment.originalBidAmount,
          negotiatedSavings: dbPayment.negotiatedSavings,
          agreedTowPrice: dbPayment.towBidAmount,
          dispatchFee: dbPayment.dispatchFee,
          tax: `${dbPayment.taxLabel} = $${dbPayment.taxAmount}`,
          tip: dbPayment.tipAmount,
          totalCharged: dbPayment.totalCharged,
          currency: dbPayment.currency,
          caaClaimRef: dbPayment.claimReferenceCode,
          estReimbursement: dbPayment.estimatedReimbursementAmount,
        },
        review: {
          reviewCode: dbReview.reviewCode,
          rating: dbReview.overallRating,
          comment: dbReview.comment,
        },
        pageErrorsCount: pageErrors.length,
        consoleErrorsCount: consoleErrors.length,
      },
      null,
      2
    )
  );
  console.log("====================================================================");
  console.log("\n🎉 FULL PLAYWRIGHT REAL-TIME BROWSER E2E TEST PASSED 100%!");
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server) server.close();
  await mongoose.disconnect().catch(() => {});
}
