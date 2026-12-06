import express from "express";
import { ZipArchive } from "archiver";
import multer from "multer";
import unzipper from "unzipper";
import fs from "node:fs/promises";
import bcrypt from "bcryptjs";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import db from "../../database/db.js";
import { authenticateAdmin } from "../../middleware/adminAuthMiddleware.js";
import {
  normalizeAdminRole,
  requireAdminPermission,
} from "../../middleware/adminPermissionMiddleware.js";
import {
  getAccountExpirationDate,
  getPromotionHeader,
  getPromotionHeroEnabled,
  updateAccountExpirationDate,
  updatePromotionHeader,
} from "../../database/systemSettings.js";
import { lockPromotionSlides } from "../../database/promotionSlides.js";
import { listFaqs, replaceFaqs } from "../../database/faq.js";
import {
  listPendingPromotionHeaderRequests,
  reviewPromotionHeaderRequest,
} from "../../database/promotionHeaderRequests.js";
import { logAudit } from "../../utils/auditLogger.js";
import {
  getFromB2,
  isB2Configured,
  listB2Objects,
  uploadToB2,
} from "../../utils/b2Storage.js";
import {
  createDatabaseDump,
  restoreDatabaseDump,
} from "../../utils/systemBackup.js";
import { runDataRetentionCycle } from "../../utils/dataRetentionScheduler.js";
import {
  isGmailConfigured,
  resetAllSellerPasswordsForSemester,
} from "../../utils/semesterPasswordReset.js";

const router = express.Router();

const MAX_FAQS = 50;
const MAX_QUESTION_LENGTH = 255;
const MAX_ANSWER_LENGTH = 5000;
const MAX_PROMOTION_HEADER_MESSAGE_LENGTH = 200;
const MAX_PROMOTION_HEADER_BUTTON_LABEL_LENGTH = 60;
const MAX_BACKUP_SIZE_MB = Math.max(
  500,
  Number.parseInt(process.env.BACKUP_MAX_SIZE_MB || "2048", 10) || 2048,
);
const SYSTEM_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const BACKUP_EXCLUDED_PATHS = [
  "**/node_modules/**",
  "**/.git/**",
  "**/.cache/**",
  "**/dist/**",
  "**/coverage/**",
  "**/.env",
  "**/.env.*",
  "**/*.log",
  "**/*.bak",
  "**/*.pem",
  "**/*.key",
  "**/credentials.json",
  "**/service-account*.json",
  "**/secrets/**",
  "**/PAYMONGO_COMMANDS.txt",
  "**/customer-accounts.csv",
  "**/student-updates.csv",
  "**/verified-student-artworks.csv",
];
const backupUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BACKUP_SIZE_MB * 1024 * 1024 },
});
const BACKUP_ROLES = new Set(["super admin", "admin", "moderator"]);
const BACKUP_IMPORT_ROLES = new Set(["super admin", "admin"]);

const requireSystemBackupAccess = (req, res, next) => {
  db.query(
    "SELECT role FROM admin_role WHERE admin_id = ?",
    [req.user.admin_id],
    async (error, results) => {
      if (error) {
        return res.status(500).json({ message: "Unable to verify backup permissions." });
      }
      const role = normalizeAdminRole(results[0]?.role);
      if (BACKUP_ROLES.has(role)) {
        req.adminBackupRole = role;
        return next();
      }
      try {
        await logAudit({
          action: "SYSTEM_BACKUP_ACCESS_ATTEMPT",
          actor: req.user.username || req.user.admin_id,
          role: role || req.user.role || "Unknown",
          status: "FAILED",
          information: "Backup export/import attempted by an admin role without backup access.",
        });
      } catch (auditError) {
        console.error("Unable to record denied system backup attempt:", auditError.message);
      }
      return res.status(403).json({
        message: "Only Admin and Semi Admin accounts can export or import backups.",
      });
    },
  );
};

const requireBackupPassword = async (req, res, next) => {
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!password) {
    return res.status(400).json({ message: "Admin password is required." });
  }
  try {
    const [rows] = await db.promise().query(
      "SELECT password FROM admin WHERE admin_id = ?",
      [req.user.admin_id],
    );
    if (!rows[0] || !(await bcrypt.compare(password, rows[0].password))) {
      try {
        await logAudit({
          action: "SYSTEM_BACKUP_PASSWORD_ATTEMPT",
          actor: req.user.username || req.user.admin_id,
          role: req.adminBackupRole,
          status: "FAILED",
          information: "Incorrect admin password supplied for a system backup action.",
        });
      } catch (auditError) {
        console.error("Unable to record failed backup password attempt:", auditError.message);
      }
      return res.status(401).json({ message: "Incorrect admin password." });
    }
    return next();
  } catch (error) {
    console.error("Unable to verify backup password:", error.message);
    return res.status(500).json({ message: "Unable to verify admin password." });
  }
};

const requireTrustedBackupImport = async (req, res, next) => {
  if (BACKUP_IMPORT_ROLES.has(req.adminBackupRole)) {
    return next();
  }
  try {
    await logAudit({
      action: "SYSTEM_BACKUP_IMPORT_ACCESS_ATTEMPT",
      actor: req.user.username || req.user.admin_id,
      role: req.adminBackupRole || req.user.role || "Unknown",
      status: "FAILED",
      information: "Database restore attempted by an admin role without restore access.",
    });
  } catch (auditError) {
    console.error("Unable to record denied backup import attempt:", auditError.message);
  }
  return res.status(403).json({
    message: "Only Admin and Super Admin accounts can import system backups.",
  });
};

const validatePromotionHeader = (header) => {
  const message =
    typeof header?.message === "string" ? header.message.trim() : "";
  const buttonLabel =
    typeof header?.button_label === "string" ? header.button_label.trim() : "";
  const buttonUrl =
    typeof header?.button_url === "string" ? header.button_url.trim() : "";

  if (!message || message.length > MAX_PROMOTION_HEADER_MESSAGE_LENGTH) {
    return {
      error: `Enter a message up to ${MAX_PROMOTION_HEADER_MESSAGE_LENGTH} characters.`,
    };
  }
  if (!buttonLabel || buttonLabel.length > MAX_PROMOTION_HEADER_BUTTON_LABEL_LENGTH) {
    return {
      error: `Enter a button label up to ${MAX_PROMOTION_HEADER_BUTTON_LABEL_LENGTH} characters.`,
    };
  }
  if (
    !buttonUrl.startsWith("/") ||
    buttonUrl.startsWith("//") ||
    buttonUrl.includes("\\") ||
    /[\u0000-\u001f]/.test(buttonUrl) ||
    new URL(buttonUrl, "http://artmatch.local").origin !== "http://artmatch.local"
  ) {
    return { error: "Use a valid site path for the button destination." };
  }

  return {
    value: {
      message,
      button_label: buttonLabel,
      button_url: buttonUrl,
    },
  };
};

function validateFaqs(faqs) {
  if (!Array.isArray(faqs)) {
    return "FAQ list must be an array.";
  }
  if (faqs.length > MAX_FAQS) {
    return `You can add up to ${MAX_FAQS} frequently asked questions.`;
  }
  for (const [index, faq] of faqs.entries()) {
    if (!faq || typeof faq !== "object" || Array.isArray(faq)) {
      return `FAQ ${index + 1} is not valid.`;
    }
    const question = typeof faq.question === "string" ? faq.question.trim() : "";
    const answer = typeof faq.answer === "string" ? faq.answer.trim() : "";
    if (!question) {
      return `FAQ ${index + 1}: the question is required.`;
    }
    if (question.length > MAX_QUESTION_LENGTH) {
      return `FAQ ${index + 1}: the question must be ${MAX_QUESTION_LENGTH} characters or fewer.`;
    }
    if (!answer) {
      return `FAQ ${index + 1}: the answer is required.`;
    }
    if (answer.length > MAX_ANSWER_LENGTH) {
      return `FAQ ${index + 1}: the answer must be ${MAX_ANSWER_LENGTH} characters or fewer.`;
    }
  }
  return null;
}

router.get("/promotion-hero", authenticateAdmin, async (_req, res) => {
  try {
    const enabled = await getPromotionHeroEnabled();
    return res.json({ enabled });
  } catch (error) {
    console.error("Unable to load promotion hero setting:", error.code || error.name);
    return res.status(500).json({ message: "Unable to load promotion hero setting." });
  }
});

router.get("/promotion-header", authenticateAdmin, async (_req, res) => {
  try {
    return res.json(await getPromotionHeader());
  } catch (error) {
    console.error("Unable to load promotion header:", error.code || error.name);
    return res.status(500).json({ message: "Unable to load promotion header." });
  }
});

router.put(
  "/promotion-header",
  authenticateAdmin,
  requireAdminPermission("can_edit"),
  async (req, res) => {
    const validation = validatePromotionHeader(req.body);
    if (validation.error) {
      return res.status(400).json({ message: validation.error });
    }

    try {
      const header = await updatePromotionHeader(validation.value);
      try {
        await logAudit({
          action: "UPDATE_PROMOTION_HEADER",
          actor: req.user.username || req.user.admin_id,
          role: req.user.role || "Admin",
          status: "SUCCESS",
          information: "Buyer promotion header content updated.",
        });
      } catch (auditError) {
        console.error(
          "Promotion header saved but audit logging failed:",
          auditError.message,
        );
      }
      return res.json({ message: "Promotion header saved.", header });
    } catch (error) {
      console.error("Unable to save promotion header:", error.code || error.name);
      return res.status(500).json({ message: "Unable to save promotion header." });
    }
  },
);

router.get("/promotion-header/requests", authenticateAdmin, async (_req, res) => {
  try {
    return res.json(await listPendingPromotionHeaderRequests());
  } catch (error) {
    console.error("Unable to load promo header requests:", error.code || error.name);
    return res.status(500).json({ message: "Unable to load promo header requests." });
  }
});

router.post(
  "/promotion-header/requests/:requestId/review",
  authenticateAdmin,
  requireAdminPermission("can_edit"),
  async (req, res) => {
    const requestId = Number(req.params.requestId);
    const decision = req.body?.decision;
    if (!Number.isSafeInteger(requestId) || requestId <= 0) {
      return res.status(400).json({ message: "Invalid promo header request ID." });
    }
    if (!["accept", "reject"].includes(decision)) {
      return res.status(400).json({ message: "Choose whether to accept or reject the request." });
    }

    try {
      const request = await reviewPromotionHeaderRequest(
        requestId,
        req.user.admin_id,
        decision,
      );
      try {
        await logAudit({
          action: decision === "accept" ? "APPROVE_PROMO_HEADER" : "REJECT_PROMO_HEADER",
          actor: req.user.username || req.user.admin_id,
          role: req.user.role || "Admin",
          status: "SUCCESS",
          information: `Promo header request ${requestId} was ${decision === "accept" ? "approved and published" : "rejected"}.`,
        });
      } catch (auditError) {
        console.error(
          "Promo header reviewed but audit logging failed:",
          auditError.message,
        );
      }
      return res.json({ request });
    } catch (error) {
      if (error.status) {
        return res.status(error.status).json({ message: error.message });
      }
      console.error("Unable to review promo header request:", error.code || error.name);
      return res.status(500).json({ message: "Unable to review promo header request." });
    }
  },
);

router.put(
  "/promotion-hero",
  authenticateAdmin,
  requireAdminPermission("can_edit"),
  async (req, res) => {
    if (typeof req.body?.enabled !== "boolean") {
      return res.status(400).json({ message: "Choose whether the default hero slide is enabled." });
    }
    let connection;
    try {
      connection = await db.promise().getConnection();
      await connection.beginTransaction();
      if (!req.body.enabled) {
        await lockPromotionSlides(connection);
        const [visibleSlides] = await connection.query(
          `SELECT COUNT(*) AS slide_count
           FROM promotion_slides
           WHERE status = 'Published'
             AND (student_id IS NULL OR published_until IS NULL
                  OR published_until > CURRENT_TIMESTAMP)`,
        );
        if (Number(visibleSlides[0]?.slide_count) < 1) {
          await connection.rollback();
          return res.status(409).json({
            message: "Publish at least one promotion slide before turning off the default hero.",
          });
        }
      }
      const enabled = req.body.enabled;
      await connection.query(
        `INSERT INTO system_settings (setting_key, setting_value)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        ["promotion_hero_enabled", enabled ? "1" : "0"],
      );
      await connection.commit();
      return res.json({ enabled });
    } catch (error) {
      if (connection) await connection.rollback().catch(() => {});
      console.error("Unable to update promotion hero setting:", error.code || error.name);
      return res.status(500).json({ message: "Unable to update promotion hero setting." });
    } finally {
      connection?.release();
    }
  },
);

router.post(
  "/backup",
  authenticateAdmin,
  requireSystemBackupAccess,
  requireBackupPassword,
  async (req, res) => {
    let connection;
    try {
      connection = await new Promise((resolve, reject) => {
        db.getConnection((error, result) => (error ? reject(error) : resolve(result)));
      });
      const [tableRows] = await connection.promise().query("SHOW FULL TABLES");
      const tables = tableRows.map((row) => {
        const [name, type] = Object.values(row);
        return { name, type: String(type).toUpperCase() };
      });
      const cloudObjects = [];
      if (isB2Configured()) {
        for await (const object of listB2Objects("app-uploads/")) {
          const key = String(object.Key || "");
          const normalizedKey = path.posix.normalize(key);
          if (!normalizedKey.startsWith("app-uploads/") || normalizedKey.includes("../")) {
            throw new Error("Cloud storage returned an invalid backup path.");
          }
          cloudObjects.push(key);
        }
      }

      const archive = new ZipArchive({ zlib: { level: 1 } });
      const archiveName = `artmatch-system-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.zip`;
      const backupInfo = [
        "ArtMatch system backup",
        `Created: ${new Date().toISOString()}`,
        `Database: ${process.env.DB_NAME || "configured database"}`,
        "Includes: application source, local uploads, and database SQL export.",
        `Cloud uploads: ${isB2Configured() ? `${cloudObjects.length} object(s)` : "not configured"}`,
        "Credentials, .env files, dependency folders, caches, and logs are excluded.",
        "",
        "Restore the SQL export into an empty database, copy the system folder into the application directory,",
        "restore cloud-storage files to the configured B2 bucket when present, then configure environment variables",
        "from your own secure source. This archive intentionally does not contain credentials.",
      ].join("\n");

      archive.glob("**/*", {
        cwd: SYSTEM_ROOT,
        dot: true,
        ignore: BACKUP_EXCLUDED_PATHS,
      }, { prefix: "system" });
      archive.append(backupInfo, { name: "BACKUP-README.txt" });
      archive.append(Readable.from(createDatabaseDump(connection, tables), {
        objectMode: false,
        encoding: "utf8",
      }), {
        name: "database/backup.sql",
      });
      for (const key of cloudObjects) {
        archive.append(
          Readable.from((async function* streamCloudObject() {
            const object = await getFromB2(key);
            if (!object.Body) throw new Error(`Cloud backup object has no content: ${key}`);
            for await (const chunk of object.Body) yield chunk;
          }())),
          { name: `cloud-storage/${key}` },
        );
      }

      res.set({
        "Cache-Control": "no-store",
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${archiveName}"`,
        "X-Content-Type-Options": "nosniff",
      });

      const completed = new Promise((resolve, reject) => {
        archive.on("error", reject);
        res.on("finish", resolve);
        res.on("close", () => {
          if (!res.writableFinished) reject(new Error("Backup download was interrupted."));
        });
      });
      archive.on("warning", (error) => {
        console.error("System backup archive warning:", error);
        archive.emit("error", error);
      });
      archive.on("error", (error) => {
        console.error("System backup archive failed:", error);
        if (!res.destroyed) res.destroy(error);
      });
      archive.pipe(res);
      void archive.finalize().catch((error) => archive.emit("error", error));
      await completed;

      try {
        await logAudit({
          action: "SYSTEM_BACKUP_DOWNLOADED",
          actor: req.user.admin_id,
          role: req.adminBackupRole,
          status: "SUCCESS",
          information: `Downloaded system backup archive (${tables.length} database object(s), ${cloudObjects.length} cloud file(s)).`,
        });
      } catch (error) {
        console.error("Unable to record system backup audit event:", error);
      }
    } catch (error) {
      console.error("System backup creation failed:", error);
      if (!res.headersSent) {
        return res.status(500).json({ message: "Unable to create the system backup." });
      }
      if (!res.destroyed) res.destroy(error);
    } finally {
      connection?.release();
    }
  },
);

router.post(
  "/backup/import",
  authenticateAdmin,
  requireSystemBackupAccess,
  requireTrustedBackupImport,
  backupUpload.single("backup"),
  requireBackupPassword,
  async (req, res) => {
    let connection;
    try {
      if (!req.file) {
        return res.status(400).json({ message: "Choose a system backup ZIP file." });
      }

      const entries = await unzipper.Open.buffer(req.file.buffer);
      const databaseEntry = entries.files.find(
        (entry) => entry.path === "database/backup.sql",
      );
      if (!databaseEntry || databaseEntry.type !== "File") {
        return res.status(400).json({
          message: "This file is not a valid ArtMatch system backup.",
        });
      }

      const databaseSql = await databaseEntry.buffer();
      if (!databaseSql.toString("utf8").startsWith("-- ArtMatch database backup.")) {
        return res.status(400).json({
          message: "This file does not contain a valid ArtMatch database backup.",
        });
      }

      connection = await new Promise((resolve, reject) => {
        db.getConnection((error, result) => (error ? reject(error) : resolve(result)));
      });
      await restoreDatabaseDump(connection, databaseSql.toString("utf8"));

      const uploadsRoot = path.resolve(SYSTEM_ROOT, "uploads");
      let restoredLocalFiles = 0;
      let restoredCloudFiles = 0;
      for (const entry of entries.files) {
        if (entry.type !== "File") continue;
        if (entry.path.startsWith("system/uploads/")) {
          const relativePath = path.posix.relative("system/uploads", entry.path);
          const targetPath = path.resolve(uploadsRoot, ...relativePath.split("/"));
          if (!targetPath.startsWith(`${uploadsRoot}${path.sep}`)) {
            throw new Error("Backup contains an invalid local upload path.");
          }
          await fs.mkdir(path.dirname(targetPath), { recursive: true });
          await fs.writeFile(targetPath, await entry.buffer());
          restoredLocalFiles += 1;
        } else if (entry.path.startsWith("cloud-storage/") && isB2Configured()) {
          const key = path.posix.relative("cloud-storage", entry.path);
          if (!key.startsWith("app-uploads/") || key.includes("../")) {
            throw new Error("Backup contains an invalid cloud storage path.");
          }
          await uploadToB2({
            key,
            body: await entry.buffer(),
          });
          restoredCloudFiles += 1;
        }
      }

      try {
        await logAudit({
          action: "SYSTEM_BACKUP_IMPORTED",
          actor: req.user.admin_id,
          role: req.adminBackupRole,
          status: "SUCCESS",
          information: `Imported system backup (${restoredLocalFiles} local file(s), ${restoredCloudFiles} cloud file(s)).`,
        });
      } catch (auditError) {
        console.error("System backup imported but audit logging failed:", auditError.message);
      }
      return res.json({
        message: "System backup imported successfully.",
        restoredLocalFiles,
        restoredCloudFiles,
      });
    } catch (error) {
      console.error("System backup import failed:", error);
      try {
        await logAudit({
          action: "SYSTEM_BACKUP_IMPORTED",
          actor: req.user.admin_id,
          role: req.adminBackupRole,
          status: "FAILED",
          information: "System backup import failed before completion.",
        });
      } catch (auditError) {
        console.error("Unable to record failed system backup import:", auditError.message);
      }
      return res.status(500).json({ message: "Unable to import the system backup." });
    } finally {
      connection?.release();
    }
  },
);

router.get("/account-expiration", authenticateAdmin, (_req, res) => {
  getAccountExpirationDate((error, date) => {
    if (error) {
      console.error("Unable to load account expiration date:", error);
      return res.status(500).json({ message: "Unable to load account expiration date." });
    }
    return res.json({ date, mailerConfigured: isGmailConfigured() });
  });
});

router.put(
  "/account-expiration",
  authenticateAdmin,
  requireAdminPermission("can_edit"),
  async (req, res) => {
    const date = req.body?.date;
    const password =
      typeof req.body?.password === "string" ? req.body.password : "";

    if (typeof date !== "string") {
      return res.status(400).json({
        message: "Choose a valid expiration date.",
      });
    }

    if (!password.trim()) {
      return res.status(400).json({ message: "Admin password is required." });
    }

    try {
      const [rows] = await db.promise().query(
        "SELECT password FROM admin WHERE admin_id = ?",
        [req.user.admin_id],
      );
      if (!rows[0] || !(await bcrypt.compare(password, rows[0].password))) {
        try {
          await logAudit({
            action: "ACCOUNT_EXPIRATION_PASSWORD_ATTEMPT",
            actor: req.user.username || req.user.admin_id,
            role: req.user.role || "Admin",
            status: "FAILED",
            information:
              "Incorrect admin password supplied when updating shared account expiration date.",
          });
        } catch (auditError) {
          console.error(
            "Unable to record failed expiration password attempt:",
            auditError.message,
          );
        }
        return res.status(401).json({ message: "Incorrect admin password." });
      }

      const updatedAccounts = await updateAccountExpirationDate(date);
      return res.json({ date, updatedAccounts });
    } catch (error) {
      if (error.status === 400) {
        return res.status(400).json({ message: error.message });
      }
      console.error("Unable to update account expiration date:", error);
      return res.status(500).json({ message: "Unable to update account expiration date." });
    }
  },
);

router.post(
  "/account-expiration/reset-passwords",
  authenticateAdmin,
  requireAdminPermission("can_edit"),
  async (req, res) => {
    const password =
      typeof req.body?.password === "string" ? req.body.password : "";

    if (!password.trim()) {
      return res.status(400).json({ message: "Admin password is required." });
    }

    try {
      const [rows] = await db.promise().query(
        "SELECT password FROM admin WHERE admin_id = ?",
        [req.user.admin_id],
      );
      if (!rows[0] || !(await bcrypt.compare(password, rows[0].password))) {
        try {
          await logAudit({
            action: "SEMESTER_PASSWORD_RESET_PASSWORD_ATTEMPT",
            actor: req.user.username || req.user.admin_id,
            role: req.user.role || "Admin",
            status: "FAILED",
            information:
              "Incorrect admin password supplied when attempting to reset semester seller passwords.",
          });
        } catch (auditError) {
          console.error(
            "Unable to record failed semester reset password attempt:",
            auditError.message,
          );
        }
        return res.status(401).json({ message: "Incorrect admin password." });
      }

      const summary = await resetAllSellerPasswordsForSemester({
        actor: req.user?.username || req.user?.admin_id || "Admin",
        role: req.user?.role || "Admin",
      });
      const message = !summary.mailerConfigured
        ? "Seller passwords reset (Gmail not configured)."
        : "Seller passwords reset and Gmail notifications sent.";
      return res.json({
        message,
        summary,
      });
    } catch (error) {
      console.error("Unable to reset seller passwords for semester expiration:", error);
      return res.status(500).json({
        message: "Unable to reset seller passwords right now.",
      });
    }
  },
);

router.get("/faqs", authenticateAdmin, async (_req, res) => {
  try {
    const faqs = await listFaqs();
    return res.json({ faqs });
  } catch (error) {
    console.error("Unable to load FAQs:", error.code || error.name);
    return res.status(500).json({ message: "Unable to load FAQs." });
  }
});

router.put(
  "/faqs",
  authenticateAdmin,
  requireAdminPermission("can_edit"),
  async (req, res) => {
    const validationError = validateFaqs(req.body?.faqs);
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    const faqs = req.body.faqs.map(({ question, answer }) => ({
      question: question.trim(),
      answer: answer.trim(),
    }));

    try {
      const savedFaqs = await replaceFaqs(faqs);
      try {
        await logAudit({
          action: "UPDATE_FAQ_ENTRIES",
          actor: req.user.username || req.user.admin_id,
          role: req.user.role || "Admin",
          status: "SUCCESS",
          information: `FAQ entries updated (${savedFaqs.length} item(s)).`,
        });
      } catch (auditError) {
        console.error("FAQs saved but audit logging failed:", auditError.message);
      }
      return res.json({ message: "FAQs saved.", faqs: savedFaqs });
    } catch (error) {
      console.error("Unable to save FAQs:", error.code || error.name);
      return res.status(500).json({ message: "Unable to save FAQs." });
    }
  },
);

router.post(
  "/privacy/run-retention",
  authenticateAdmin,
  requireAdminPermission("can_edit"),
  async (req, res) => {
    try {
      const result = await runDataRetentionCycle();
      await logAudit({
        action: "MANUAL_DATA_RETENTION_RUN",
        actor: req.user?.username || req.user?.admin_id || "Admin",
        role: req.user?.role || "Admin",
        status: "SUCCESS",
        information: `Executed RA 10173 data retention cycle: ${result.expiredAccountsCount} account(s) expired, ${result.disposedAccountsCount} long-expired student PII record(s) disposed.`,
      }).catch(() => {});
      return res.json({
        message: `Data retention cycle completed: ${result.expiredAccountsCount} account(s) expired, ${result.disposedAccountsCount} expired record(s) anonymized.`,
        ...result,
      });
    } catch (error) {
      console.error("Manual data retention run failed:", error);
      return res.status(500).json({
        message: "Unable to execute data retention cycle.",
      });
    }
  },
);

router.post(
  "/privacy/breach-notification",
  authenticateAdmin,
  requireAdminPermission("can_edit"),
  async (req, res) => {
    const targetAudience = String(req.body?.audience || "all")
      .trim()
      .toLowerCase();
    const incidentSummary = String(req.body?.summary || "").trim();
    const protectiveSteps = String(req.body?.protective_steps || "").trim();

    if (!["all", "buyers", "sellers"].includes(targetAudience)) {
      return res.status(400).json({
        message: "Select a valid target audience (all, buyers, or sellers).",
      });
    }
    if (!incidentSummary || incidentSummary.length < 15 || incidentSummary.length > 1000) {
      return res.status(400).json({
        message:
          "Enter an incident summary between 15 and 1,000 characters.",
      });
    }

    const fullNotificationMessage = protectiveSteps
      ? `[RA 10173 Security & Privacy Advisory] ${incidentSummary} — Recommended Action: ${protectiveSteps}`
      : `[RA 10173 Security & Privacy Advisory] ${incidentSummary}`;

    try {
      let notifiedBuyers = 0;
      let notifiedSellers = 0;

      if (targetAudience === "all" || targetAudience === "buyers") {
        const [buyerResult] = await db.promise().query(
          `INSERT INTO account_notifications (role, account_id, notification_type, message, is_read)
           SELECT 'buyer', customer_id, 'security_alert', ?, FALSE
           FROM customer`,
          [fullNotificationMessage],
        );
        notifiedBuyers = Number(buyerResult?.affectedRows || 0);
      }

      if (targetAudience === "all" || targetAudience === "sellers") {
        const [sellerResult] = await db.promise().query(
          `INSERT INTO account_notifications (role, account_id, notification_type, message, is_read)
           SELECT 'seller', student_id, 'security_alert', ?, FALSE
           FROM student`,
          [fullNotificationMessage],
        );
        notifiedSellers = Number(sellerResult?.affectedRows || 0);
      }

      await logAudit({
        action: "SECURITY_BREACH_ALERT",
        actor: req.user?.username || req.user?.admin_id || "Admin",
        role: req.user?.role || "Admin",
        status: "SUCCESS",
        information: `Dispatched NPC Circular 16-03 security/breach notification to ${notifiedBuyers} buyer(s) and ${notifiedSellers} seller(s): ${incidentSummary.slice(0, 200)}`,
      }).catch(() => {});

      return res.json({
        message: `Security notification dispatched to ${notifiedBuyers} buyer(s) and ${notifiedSellers} seller(s) and logged to the security audit trail.`,
        notifiedBuyers,
        notifiedSellers,
      });
    } catch (error) {
      console.error("Unable to dispatch breach notification:", error);
      return res.status(500).json({
        message: "Unable to dispatch security notification.",
      });
    }
  },
);

export default router;
