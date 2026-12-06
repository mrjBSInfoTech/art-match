import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import db from "../database/db.js";
import { logAudit } from "./auditLogger.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_UPDATE_CONCURRENCY = 8;
const EMAIL_SEND_CONCURRENCY = 3;
const DEFAULT_VERCEL_URL = "https://art-match-indol.vercel.app";

function isLocalOrPrivateUrl(rawUrl) {
  try {
    const { hostname } = new URL(rawUrl);
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname.startsWith("192.168.") ||
      hostname.startsWith("10.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname)
    );
  } catch {
    return true;
  }
}

async function runWithConcurrency(items, concurrency, worker) {
  if (!Array.isArray(items) || items.length === 0) return;
  const limit = Math.max(1, Math.min(concurrency, items.length));
  let nextIndex = 0;

  const workers = Array.from({ length: limit }, async () => {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      await worker(items[currentIndex], currentIndex);
    }
  });

  await Promise.all(workers);
}

export function getSellerLoginUrl(env = process.env) {
  const explicitEmailUrl = String(env.EMAIL_APP_URL || "").trim();
  if (explicitEmailUrl) {
    return `${explicitEmailUrl.replace(/\/+$/, "")}/seller/login`;
  }

  const candidates = [env.PUBLIC_APP_URL, env.FRONTEND_URL]
    .map((value) => String(value || "").trim())
    .filter(Boolean);

  const publicCandidate = candidates.find((url) => !isLocalOrPrivateUrl(url));
  const baseUrl = (publicCandidate || DEFAULT_VERCEL_URL).replace(/\/+$/, "");
  return `${baseUrl}/seller/login`;
}

export function getGmailConfig(env = process.env) {
  const user = String(env.GMAIL_USER || env.SMTP_USER || "").trim();
  const appPassword = String(
    env.GMAIL_APP_PASSWORD || env.SMTP_PASS || "",
  )
    .replace(/\s+/g, "")
    .trim();
  const senderName =
    String(env.GMAIL_SENDER_NAME || "ArtMatch").trim() || "ArtMatch";

  return { user, appPassword, senderName };
}

export function isGmailConfigured(env = process.env) {
  const { user, appPassword } = getGmailConfig(env);
  return Boolean(user && appPassword);
}

export function createGmailTransporter(env = process.env) {
  const { user, appPassword } = getGmailConfig(env);
  if (!user || !appPassword) {
    return null;
  }

  return nodemailer.createTransport({
    service: "gmail",
    pool: true,
    maxConnections: EMAIL_SEND_CONCURRENCY,
    maxMessages: 100,
    auth: {
      user,
      pass: appPassword,
    },
  });
}

export function buildTemporaryPasswordFromLastName(lastName) {
  return String(lastName || "")
    .trim()
    .toUpperCase();
}

export function buildSemesterResetEmail({
  studentNumber,
  lastName,
  loginUrl = getSellerLoginUrl(),
}) {
  const username = String(studentNumber || "").trim();
  const temporaryPassword = buildTemporaryPasswordFromLastName(lastName);
  const safeLoginUrl = String(loginUrl || getSellerLoginUrl()).trim();

  const text = [
    `Your username is [${username}] and your temporary password is [${temporaryPassword}]. You may change your password and keep it secured.`,
    "",
    "Click the link below to log in to the system:",
    safeLoginUrl,
  ].join("\n");

  const escapeHtml = (value) =>
    String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; color: #1e293b; line-height: 1.6; max-width: 560px; margin: 0 auto;">
      <p>
        Your username is <strong>[${escapeHtml(username)}]</strong> and your temporary password is
        <strong>[${escapeHtml(temporaryPassword)}]</strong>. You may change your password and keep it secured.
      </p>
      <p style="margin-top: 16px;">
        Click the link below to log in to the system:<br />
        <a href="${escapeHtml(safeLoginUrl)}" style="color: #ef3340; font-weight: 700;">
          ${escapeHtml(safeLoginUrl)}
        </a>
      </p>
    </div>
  `.trim();

  // Include the student number in the subject so Gmail never groups different
  // students' reset emails into the same conversation thread.
  const subject = username
    ? `ArtMatch - Semester Account Reset [${username}]`
    : "ArtMatch - Semester Account Reset & Temporary Password";

  return {
    subject,
    text,
    html,
    temporaryPassword,
  };
}

export async function resetStudentPasswordsAndNotify({
  students = [],
  dbExecutor = db.promise(),
  transporter = null,
  env = process.env,
  loginUrl = getSellerLoginUrl(env),
  logger = console,
} = {}) {
  const list = Array.isArray(students) ? students : [];
  const gmailConfig = getGmailConfig(env);
  const createdInternalTransporter =
    transporter === null && isGmailConfigured(env);
  const activeTransporter =
    transporter !== null
      ? transporter
      : createdInternalTransporter
        ? createGmailTransporter(env)
        : null;
  const mailerConfigured = Boolean(activeTransporter);

  const summary = {
    totalStudents: list.length,
    passwordsReset: 0,
    emailsSent: 0,
    emailsFailed: 0,
    skippedNoEmail: 0,
    skippedNoLastName: 0,
    mailerConfigured,
  };

  const emailQueue = [];

  try {
    // 1. Reset every eligible student's password in bounded concurrent batches.
    await runWithConcurrency(
      list,
      PASSWORD_UPDATE_CONCURRENCY,
      async (student) => {
        const studentId = student?.student_id;
        const studentNumber = String(student?.student_number || "").trim();
        const temporaryPassword = buildTemporaryPasswordFromLastName(
          student?.last_name,
        );

        if (!studentId || !temporaryPassword) {
          summary.skippedNoLastName += 1;
          return;
        }

        const passwordHash = await bcrypt.hash(temporaryPassword, 10);
        await dbExecutor.query(
          `UPDATE student
           SET password = ?,
               must_change_password = 1
           WHERE student_id = ?`,
          [passwordHash, studentId],
        );
        summary.passwordsReset += 1;

        const recipientEmail = String(student?.email || "").trim();
        if (!recipientEmail || !EMAIL_PATTERN.test(recipientEmail)) {
          summary.skippedNoEmail += 1;
          return;
        }

        if (!activeTransporter) {
          summary.emailsFailed += 1;
          return;
        }

        emailQueue.push({
          studentId,
          studentNumber,
          lastName: student.last_name,
          recipientEmail,
        });
      },
    );

    // 2. Send an isolated, single-recipient email to each student with anti-threading headers.
    await runWithConcurrency(
      emailQueue,
      EMAIL_SEND_CONCURRENCY,
      async (item) => {
        try {
          const emailPayload = buildSemesterResetEmail({
            studentNumber: item.studentNumber,
            lastName: item.lastName,
            loginUrl,
          });
          await activeTransporter.sendMail({
            from: gmailConfig.user
              ? `"${gmailConfig.senderName}" <${gmailConfig.user}>`
              : `"${gmailConfig.senderName}"`,
            to: item.recipientEmail,
            subject: emailPayload.subject,
            text: emailPayload.text,
            html: emailPayload.html,
            headers: {
              "X-Entity-Ref-ID": `${item.studentId}-${crypto.randomUUID()}`,
              "Auto-Submitted": "auto-generated",
            },
          });
          summary.emailsSent += 1;
        } catch (mailError) {
          summary.emailsFailed += 1;
          logger.warn(
            `Unable to send semester password reset email to ${item.recipientEmail}:`,
            mailError?.message || mailError,
          );
        }
      },
    );
  } finally {
    if (createdInternalTransporter && typeof activeTransporter?.close === "function") {
      activeTransporter.close();
    }
  }

  return summary;
}

export async function resetAllSellerPasswordsForSemester({
  actor = "Admin",
  role = "Admin",
  logger = console,
} = {}) {
  const [students] = await db.promise().query(
    `SELECT student_id, student_number, last_name, email
     FROM student
     ORDER BY student_id ASC`,
  );

  const summary = await resetStudentPasswordsAndNotify({
    students,
    dbExecutor: db.promise(),
    logger,
  });

  await logAudit({
    action: "SEMESTER_PASSWORD_RESET_AND_NOTIFY",
    actor,
    role,
    status: "SUCCESS",
    information: `Reset ${summary.passwordsReset} seller password(s) to uppercase last names; emailed ${summary.emailsSent} student(s) (${summary.skippedNoEmail} without email, ${summary.emailsFailed} failed).`,
  }).catch(() => {});

  return summary;
}
