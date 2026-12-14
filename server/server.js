// server.js
import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import bcrypt from "bcrypt";
import { connectDB } from "./src/common/database/db.js";
import userController from "./src/features/users/user.controller.js";
import wlsSessionRoutes from "./src/features/wls-session/index.js";
import assessmentController from "./src/features/wls-assessments/index.js";
import ruleRoutes from "./src/features/rules/rule.routes.js";
import { notificationController } from "./src/features/notifications/index.js";
import socialController from "./src/features/social-groups/social.controller.js";
import reportController from "./src/features/reports/index.js";
import { menuPermissionController } from "./src/features/menu-permissions/index.js";
import quizRoutes from "./src/features/quizzes/index.js";
import quizSubmissionRoutes from "./src/features/quiz-submissions/index.js";

// Explicitly import models for the seed endpoint
import { UserModel } from "./src/features/users/index.js";
import { WlsSessionModel } from "./src/features/wls-session/wlsSession.model.js";
import universityRoutes from "./src/features/university/index.js";
import attendanceController from "./src/features/wls-attendance-monitoring/index.js";
import categoryLecturesRoutes from "./src/features/category-lectures/index.js";
import { quranRoutes } from "./src/features/quran/index.js";
import ayatsRoutes from "./src/features/ayats/index.js";
import iipcEventsRoutes from "./src/features/iipc-events/index.js";
import letterheadRoutes from "./src/features/letterheads/index.js";
import buildingMaintenanceRoutes, { BuildingMaintenanceUseCase } from "./src/features/building-maintenance/index.js";
import { createHwyHelpRouter } from "./src/features/hwy-help/router.js";
import { seedDatabaseIfEmpty as seedHwyHelpIfEmpty } from "./src/features/hwy-help/seed/seedData.js";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientPublicDir = path.resolve(__dirname, "../client/public");
const clientDistDir = path.resolve(__dirname, "../client/dist");

const app = express();

app.use(cors());
app.use(express.static(clientPublicDir));
app.use(express.static(clientDistDir));

// 1. SET LIMITS AT THE TOP BEFORE ROUTES ARE MOUNTED
app.use(express.json({ limit: "30mb" }));
app.use(express.urlencoded({ limit: "30mb", extended: true }));

connectDB().then(async () => {
  try {
    await UserModel.syncIndexes();
    console.log("MongoDB indexes synchronized (including email unique index).");
  } catch (idxErr) {
    console.warn("Index sync warning:", idxErr.message);
  }
  try {
    const { runLectureMigration } = await import("./src/scripts/migrate_lecture_names.js");
    await runLectureMigration();
  } catch (mErr) {
    console.warn("Auto-migration note:", mErr.message);
  }
  try {
    const { runAyatImageMigration } = await import("./src/scripts/migrate_ayat_images.js");
    await runAyatImageMigration();
  } catch (aErr) {
    console.warn("Ayat image auto-migration note:", aErr.message);
  }
  try {
    const { UniversityUseCase } = await import("./src/features/university/university.usecase.js");
    UniversityUseCase.getOrCreateDefaultBatches().catch(() => {});
    UniversityUseCase.syncAllLectureDurationsBackground().catch(() => {});
  } catch (uErr) {
    console.warn("University background sync note:", uErr.message);
  }
  try {
    BuildingMaintenanceUseCase.seedInitialDataIfEmpty().catch(() => {});
    seedHwyHelpIfEmpty().then((r) => console.log(`[HwyHelp] MongoDB seed check: ${JSON.stringify(r)}`)).catch((hErr) => console.warn("[HwyHelp] Auto-seed note:", hErr.message));
  } catch (bmErr) {
    console.warn("Building maintenance auto-seed note:", bmErr.message);
  }
});

app.get("/api/health", (req, res) => {
  res.json({ status: "OK", timestamp: new Date().toISOString() });
});

app.use("/api/users", userController);
app.use("/api/wls-sessions", wlsSessionRoutes);
app.use("/api/assessments", assessmentController);
app.use("/api/rules", ruleRoutes);
app.use("/api/notifications", notificationController);
app.use("/api/reports", reportController);
app.use("/api/social-groups", socialController);
app.use("/api/wls-attendance", attendanceController);
app.use("/api/menu-permissions", menuPermissionController);
app.use("/api/quizzes", quizRoutes);
app.use("/api/quiz-submissions", quizSubmissionRoutes);

// Support both /api/university and /api/universities
app.use("/api/university", universityRoutes);
app.use("/api/universities", universityRoutes);
app.use("/api/category-lectures", categoryLecturesRoutes);
app.use("/api/quran", quranRoutes);
app.use("/api/ayats", ayatsRoutes);
app.use("/api/iipc-events", iipcEventsRoutes);
app.use("/api/letterheads", letterheadRoutes);
app.use("/api/building-maintenance", buildingMaintenanceRoutes);
app.use("/api/hwy-help", createHwyHelpRouter());
app.get(["/HwyHelp", "/HwyHelp/*"], (_req, res) => {
  res.sendFile(path.join(clientPublicDir, "HwyHelp", "index.html"));
});

// 3. Seed Route
app.post("/api/seed", async (req, res) => {
  try {
    await UserModel.deleteMany({});
    await WlsSessionModel.deleteMany({}); // <-- Clear old WLS sessions

    const rawPassword = "DefaultPassword123!";
    const hashedPassword = await bcrypt.hash(rawPassword, 10);

    const users = await UserModel.insertMany([
      {
        name: "Syed Imam",
        email: "syedimam@iipccanada.com",
        password: hashedPassword,
        role: "SUPER_USER",
        city: "Toronto",
        country: "Canada",
        drive: "https://drive.google.com/drive/folders/syed-sa",
      },
      {
        name: "Dr. Tariq Rahman",
        email: "tariq.super@iipc.org",
        password: hashedPassword,
        role: "SUPER_USER",
        city: "London",
        country: "UK",
        drive: "https://drive.google.com/drive/folders/tariq-sa",
      },
      {
        name: "Sheikh Ahmed Khan",
        email: "ahmed.admin@iipc.org",
        password: hashedPassword,
        role: "WLS_ADMIN",
        city: "Chicago",
        country: "USA",
      },
      ...Array.from({ length: 20 }, (_, i) => ({
        name: `Student ${i + 1}`,
        email: `student${i + 1}@iipc.org`,
        password: hashedPassword,
        role: "USER",
        city: "Dallas",
        country: "USA",
        drive: `https://drive.google.com/drive/folders/student-${i + 1}`,
      })),
    ]);

    // Seed initial WLS Session
    const initialWlsSession = await WlsSessionModel.create({
      topicName: "Tafseer & Recitation Module - Week 1",
      sessionDateTimeToronto: new Date(),
      pdfBookletUrl: "https://example.com/booklet-week1.pdf",
      quranVideoUrl: "https://youtube.com/watch?v=example",
      status: "ACTIVE",
      groupAssignments: {
        1: {
          userIds: [users[3]._id.toString()],
          adminIds: [users[2]._id.toString()],
          selectedAyats: ["Surah Al-Fatiha (1:1-7)"],
          instructions: "Initial seed instruction for Group 1",
        },
      },
    });

    res.json({
      message: "Database seeded successfully!",
      usersCount: users.length,
      wlsSessionCreated: initialWlsSession.topicName,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () =>
  console.log(`Server running on http://localhost:${PORT}`),
);
