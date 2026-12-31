import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import db from "../database/db.js";
import { logAudit } from "./auditLogger.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_UPDATE_CONCURRENCY = 8;
const EMAIL_SEND_CONCURRENCY = 3;
const EMAIL_HTTP_TIMEOUT_MS = 15000;
const SMTP_CONNECTION_TIMEOUT_MS = 10000;
const SMTP_GREETING_TIMEOUT_MS = 10000;
const SMTP_SOCKET_TIMEOUT_MS = 15000;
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
    return `${explicitEmailUrl.replace(/\/+$/, "")}/admin/login`;
  }

  const candidates = [env.PUBLIC_APP_URL, env.FRONTEND_URL]
    .map((value) => String(value || "").trim())
    .filter(Boolean);

  const publicCandidate = candidates.find((url) => !isLocalOrPrivateUrl(url));
  const baseUrl = (publicCandidate || DEFAULT_VERCEL_URL).replace(/\/+$/, "");
  return `${baseUrl}/admin/login`;
}

function parseSenderHeader(fromValue, fallbackEmail = "", fallbackName = "ArtMatch") {
  const raw = String(fromValue || "").trim();
  const angleMatch = raw.match(/^"?([^"<]*?)"?\s*<([^>]+)>$/);
  if (angleMatch) {
    return {
      name: angleMatch[1].trim() || fallbackName,
      email: angleMatch[2].trim() || fallbackEmail,
    };
  }
  if (raw && EMAIL_PATTERN.test(raw)) {
    return { name: fallbackName, email: raw };
  }
  return { name: fallbackName, email: fallbackEmail };
}

function normalizeRecipients(toValue) {
  if (Array.isArray(toValue)) {
    return toValue.map((item) => String(item || "").trim()).filter(Boolean);
  }
  return String(toValue || "")
    .split(/[;,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function getGmailConfig(env = process.env) {
  const brevoApiKey = String(env.BREVO_API_KEY || "").trim();
  const resendApiKey = String(env.RESEND_API_KEY || "").trim();
  const webhookUrl = String(env.EMAIL_WEBHOOK_URL || "").trim();
  const webhookSecret = String(env.EMAIL_WEBHOOK_SECRET || "").trim();
  const smtpUser = String(env.GMAIL_USER || env.SMTP_USER || "").trim();
  const user = String(
    env.EMAIL_FROM ||
      env.BREVO_SENDER_EMAIL ||
      env.RESEND_FROM_EMAIL ||
      smtpUser,
  ).trim();
  const appPassword = String(
    env.GMAIL_APP_PASSWORD || env.SMTP_PASS || "",
  )
    .replace(/\s+/g, "")
    .trim();
  const senderName =
    String(env.EMAIL_SENDER_NAME || env.GMAIL_SENDER_NAME || "ArtMatch").trim() ||
    "ArtMatch";

  let provider = "none";
  if (brevoApiKey && user) {
    provider = "brevo";
  } else if (resendApiKey && user) {
    provider = "resend";
  } else if (webhookUrl) {
    provider = "webhook";
  } else if (smtpUser && appPassword) {
    provider = "smtp";
  }

  return {
    provider,
    user,
    smtpUser,
    appPassword,
    senderName,
    brevoApiKey,
    resendApiKey,
    webhookUrl,
    webhookSecret,
  };
}

export function isGmailConfigured(env = process.env) {
  return getGmailConfig(env).provider !== "none";
}

function createBrevoTransporter({ brevoApiKey, user, senderName }) {
  return {
    async sendMail(mailOptions = {}) {
      const sender = parseSenderHeader(mailOptions.from, user, senderName);
      const recipients = normalizeRecipients(mailOptions.to);
      if (recipients.length === 0) {
        throw new Error("No recipient email address specified.");
      }

      const safeHeaders = {};
      if (mailOptions.headers && typeof mailOptions.headers === "object") {
        for (const [key, value] of Object.entries(mailOptions.headers)) {
          if (
            value !== undefined &&
            value !== null &&
            (key.toLowerCase().startsWith("x-") ||
              key.toLowerCase() === "reply-to")
          ) {
            safeHeaders[key] = String(value);
          }
        }
      }

      const payload = {
        sender: {
          name: sender.name || senderName,
          email: sender.email || user,
        },
        to: recipients.map((email) => ({ email })),
        subject: String(mailOptions.subject || ""),
        ...(mailOptions.html ? { htmlContent: String(mailOptions.html) } : {}),
        ...(mailOptions.text ? { textContent: String(mailOptions.text) } : {}),
        ...(Object.keys(safeHeaders).length > 0 ? { headers: safeHeaders } : {}),
      };

      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          "api-key": brevoApiKey,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(EMAIL_HTTP_TIMEOUT_MS),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const detail = data?.message || data?.code || `HTTP ${response.status}`;
        throw new Error(`Brevo API error (${response.status}): ${detail}`);
      }

      return { messageId: data?.messageId || null };
    },
    close() {},
  };
}

function createResendTransporter({ resendApiKey, user, senderName }) {
  return {
    async sendMail(mailOptions = {}) {
      const sender = parseSenderHeader(mailOptions.from, user, senderName);
      const recipients = normalizeRecipients(mailOptions.to);
      if (recipients.length === 0) {
        throw new Error("No recipient email address specified.");
      }

      const fromField = sender.email
        ? `${sender.name || senderName} <${sender.email}>`
        : String(mailOptions.from || "");

      const payload = {
        from: fromField,
        to: recipients,
        subject: String(mailOptions.subject || ""),
        ...(mailOptions.html ? { html: String(mailOptions.html) } : {}),
        ...(mailOptions.text ? { text: String(mailOptions.text) } : {}),
        ...(mailOptions.headers && Object.keys(mailOptions.headers).length > 0
          ? { headers: mailOptions.headers }
          : {}),
      };

      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(EMAIL_HTTP_TIMEOUT_MS),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const detail = data?.message || data?.name || `HTTP ${response.status}`;
        throw new Error(`Resend API error (${response.status}): ${detail}`);
      }

      return { messageId: data?.id || null };
    },
    close() {},
  };
}

function createWebhookTransporter({ webhookUrl, webhookSecret, user, senderName }) {
  return {
    async sendMail(mailOptions = {}) {
      const sender = parseSenderHeader(mailOptions.from, user, senderName);
      const recipients = normalizeRecipients(mailOptions.to);
      if (recipients.length === 0) {
        throw new Error("No recipient email address specified.");
      }

      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        redirect: "follow",
        body: JSON.stringify({
          ...(webhookSecret ? { secret: webhookSecret } : {}),
          to: recipients.join(","),
          fromName: sender.name || senderName,
          subject: String(mailOptions.subject || ""),
          text: String(mailOptions.text || ""),
          html: String(mailOptions.html || ""),
        }),
        signal: AbortSignal.timeout(EMAIL_HTTP_TIMEOUT_MS),
      });

      const rawText = await response.text().catch(() => "");
      let data = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }

      if (!response.ok || !data || data.ok !== true) {
        const detail =
          data?.error ||
          data?.message ||
          (!data && response.ok
            ? "Non-JSON response (check that Apps Script Web App access is set to 'Anyone')"
            : `HTTP ${response.status}`);
        throw new Error(`Email webhook error (${response.status}): ${detail}`);
      }

      return { messageId: data?.messageId || "webhook-sent" };
    },
    close() {},
  };
}

export function createGmailTransporter(env = process.env) {
  const cfg = getGmailConfig(env);
  if (cfg.provider === "brevo") {
    return createBrevoTransporter(cfg);
  }
  if (cfg.provider === "resend") {
    return createResendTransporter(cfg);
  }
  if (cfg.provider === "webhook") {
    return createWebhookTransporter(cfg);
  }
  if (cfg.provider !== "smtp") {
    return null;
  }

  return nodemailer.createTransport({
    service: "gmail",
    pool: true,
    maxConnections: EMAIL_SEND_CONCURRENCY,
    maxMessages: 100,
    connectionTimeout: SMTP_CONNECTION_TIMEOUT_MS,
    greetingTimeout: SMTP_GREETING_TIMEOUT_MS,
    socketTimeout: SMTP_SOCKET_TIMEOUT_MS,
    auth: {
      user: cfg.smtpUser,
      pass: cfg.appPassword,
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
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; color: #1e293b; line-height: 1.6; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <div style="margin-bottom: 14px;">
        <span style="display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.06em; background: #fef3c7; color: #92400e;">
          SEMESTER ACCOUNT RESET
        </span>
      </div>
      <h2 style="margin: 0 0 12px; color: #0f172a; font-size: 20px;">Semester Account Reset</h2>
      <p style="margin: 0 0 18px;">
        Your username is <strong>[${escapeHtml(username)}]</strong> and your temporary password is
        <strong>[${escapeHtml(temporaryPassword)}]</strong>. You may change your password and keep it secured.
      </p>
      <div style="padding: 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin: 0 0 18px; font-size: 14px;">
        <p style="margin: 0 0 8px;"><strong>Username (Student No.):</strong> <span style="font-family: monospace; font-size: 15px; font-weight: 700; color: #0f172a;">${escapeHtml(username)}</span></p>
        <p style="margin: 0;"><strong>Temporary Password:</strong> <span style="font-family: monospace; font-size: 15px; font-weight: 700; color: #0f172a;">${escapeHtml(temporaryPassword)}</span></p>
      </div>
      <p style="margin: 0 0 16px; font-size: 14px; color: #475569;">
        Click the link below to log in to the system:
      </p>
      <p style="margin: 0 0 16px;">
        <a href="${escapeHtml(safeLoginUrl)}" style="display: inline-block; padding: 10px 18px; background: #ef3340; color: #ffffff; text-decoration: none; font-weight: 700; border-radius: 8px;">
          Sign In to ArtMatch
        </a>
      </p>
      <p style="margin: 0; font-size: 12px; color: #64748b; word-break: break-all;">
        Or copy and paste this link into your browser:<br />
        <a href="${escapeHtml(safeLoginUrl)}" style="color: #ef3340; font-weight: 600;">
          ${escapeHtml(safeLoginUrl)}
        </a>
      </p>
      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 22px 0 12px;" />
      <p style="margin: 0; font-size: 12px; color: #94a3b8;">
        This is an automated notice from ArtMatch. Please change your temporary password after signing in to keep your account secure.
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
