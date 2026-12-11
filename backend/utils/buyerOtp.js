import crypto from "node:crypto";
import db from "../database/db.js";
import { getJwtSecret } from "./jwtSecret.js";
import {
  createGmailTransporter,
  getGmailConfig,
  isGmailConfigured,
} from "./semesterPasswordReset.js";

export const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const OTP_TTL_SECONDS = 300;
export const OTP_RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds
export const OTP_RESEND_COOLDOWN_SECONDS = 30;
export const OTP_MAX_ATTEMPTS = 5;

const STRICT_EMAIL_REGEX =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;

let tableEnsured = false;

export function isValidEmailAddress(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed || trimmed.length > 254 || /\s/.test(trimmed)) return false;
  const [localPart] = trimmed.split("@");
  if (
    !localPart ||
    localPart.length > 64 ||
    localPart.startsWith(".") ||
    localPart.endsWith(".") ||
    localPart.includes("..")
  ) {
    return false;
  }
  return STRICT_EMAIL_REGEX.test(trimmed);
}

export function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

export function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(email, purpose, otp) {
  const normalizedEmail = normalizeEmail(email);
  const normalizedPurpose = String(purpose || "").trim().toLowerCase();
  const normalizedOtp = String(otp || "").trim();
  return crypto
    .createHmac("sha256", getJwtSecret())
    .update(`${normalizedPurpose}:${normalizedEmail}:${normalizedOtp}`)
    .digest("hex");
}

export function verifyOtpHash(email, purpose, otp, expectedHash) {
  if (!expectedHash) return false;
  const computed = hashOtp(email, purpose, otp);
  const a = Buffer.from(computed, "hex");
  const b = Buffer.from(String(expectedHash), "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function ensureBuyerOtpTable(dbExecutor = db.promise()) {
  if (tableEnsured && dbExecutor === db.promise()) return;
  await dbExecutor.query(`
    CREATE TABLE IF NOT EXISTS buyer_email_otps (
      otp_id INT AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(150) NOT NULL,
      purpose VARCHAR(32) NOT NULL,
      otp_hash VARCHAR(128) NOT NULL,
      attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
      verified_at DATETIME NULL,
      used_at DATETIME NULL,
      expires_at DATETIME NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_buyer_email_otps_lookup (email, purpose, used_at, expires_at)
    )
  `);
  if (dbExecutor === db.promise()) {
    tableEnsured = true;
  }
}

export function buildBuyerOtpEmail({
  otp,
  purpose,
  recipientName = "",
  email = "",
  accountName = "buyer account",
}) {
  const isRegister = purpose === "register";
  const greetingName = String(recipientName || "").trim();
  const greeting = greetingName ? `Hello ${greetingName},` : "Hello,";

  const escapeHtml = (value) =>
    String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const actionLine = isRegister
    ? "Use the one-time verification code below to confirm your email and complete your ArtMatch buyer registration:"
    : `Use the one-time verification code below to reset your ArtMatch ${accountName} password:`;

  const refTag = crypto.randomBytes(3).toString("hex").toUpperCase();
  const subject = isRegister
    ? `ArtMatch - Registration Verification Code [${refTag}]`
    : `ArtMatch - Password Reset Verification Code [${refTag}]`;

  const text = [
    greeting,
    "",
    actionLine,
    "",
    `Your OTP Code: ${otp}`,
    "",
    "This code is valid for 5 minutes. Do not share this code with anyone.",
    "If you did not request this, you can safely ignore this email.",
  ].join("\n");

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; color: #1e293b; line-height: 1.6; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <h2 style="margin: 0 0 12px; color: #d43e3e; font-size: 20px;">ArtMatch Verification</h2>
      <p style="margin: 0 0 12px;">${escapeHtml(greeting)}</p>
      <p style="margin: 0 0 20px;">${escapeHtml(actionLine)}</p>
      <div style="text-align: center; padding: 18px; background: #f8f7f5; border: 1px solid #e5e5e5; border-radius: 10px; margin: 0 0 20px;">
        <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.12em; color: #64748b; margin-bottom: 6px;">One-Time Password (OTP)</div>
        <div style="font-size: 32px; font-weight: 800; letter-spacing: 0.25em; color: #222222; font-family: monospace;">${escapeHtml(otp)}</div>
      </div>
      <p style="margin: 0 0 8px; font-size: 13px; color: #475569;">
        This code expires in <strong>5 minutes</strong>. For your security, never share it with anyone.
      </p>
      <p style="margin: 0; font-size: 12px; color: #94a3b8;">
        ${email ? `Requested for ${escapeHtml(email)}. ` : ""}If you did not request this code, you may safely ignore this email.
      </p>
    </div>
  `.trim();

  return { subject, text, html };
}

export async function createAndSendBuyerOtp({
  email,
  purpose,
  recipientName = "",
  accountName = "buyer account",
  dbExecutor = db.promise(),
  transporter = null,
  env = process.env,
  now = new Date(),
} = {}) {
  const normalizedEmail = normalizeEmail(email);
  const normalizedPurpose = String(purpose || "").trim().toLowerCase();

  if (!isValidEmailAddress(normalizedEmail)) {
    const err = new Error("Please enter a valid email address.");
    err.status = 400;
    throw err;
  }

  await ensureBuyerOtpTable(dbExecutor);

  // Enforce resend cooldown so a user or bot cannot spam OTP emails.
  const [recentRows] = await dbExecutor.query(
    `SELECT otp_id, created_at
       FROM buyer_email_otps
      WHERE email = ? AND purpose = ? AND used_at IS NULL
      ORDER BY otp_id DESC
      LIMIT 1`,
    [normalizedEmail, normalizedPurpose],
  );

  if (recentRows.length > 0 && recentRows[0].created_at) {
    const elapsedMs = now.getTime() - new Date(recentRows[0].created_at).getTime();
    if (elapsedMs >= 0 && elapsedMs < OTP_RESEND_COOLDOWN_MS) {
      const waitSeconds = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000);
      const err = new Error(
        `Please wait ${waitSeconds} second(s) before requesting a new OTP.`,
      );
      err.status = 429;
      err.retryAfterSeconds = waitSeconds;
      throw err;
    }
  }

  const createdInternalTransporter =
    transporter === null && isGmailConfigured(env);
  const activeTransporter =
    transporter !== null
      ? transporter
      : createdInternalTransporter
        ? createGmailTransporter(env)
        : null;

  if (!activeTransporter) {
    const err = new Error(
      "Email verification service is not configured on the server yet.",
    );
    err.status = 503;
    throw err;
  }

  const otp = generateSixDigitOtp();
  const otpHash = hashOtp(normalizedEmail, normalizedPurpose, otp);
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  // Invalidate any previous unused OTPs for this email & purpose.
  await dbExecutor.query(
    `UPDATE buyer_email_otps
        SET used_at = CURRENT_TIMESTAMP
      WHERE email = ? AND purpose = ? AND used_at IS NULL`,
    [normalizedEmail, normalizedPurpose],
  );

  const [insertResult] = await dbExecutor.query(
    `INSERT INTO buyer_email_otps (email, purpose, otp_hash, expires_at)
     VALUES (?, ?, ?, ?)`,
    [normalizedEmail, normalizedPurpose, otpHash, expiresAt],
  );
  const otpId = insertResult.insertId;

  const gmailConfig = getGmailConfig(env);
  const emailPayload = buildBuyerOtpEmail({
    otp,
    purpose: normalizedPurpose,
    recipientName,
    email: normalizedEmail,
    accountName,
  });

  try {
    await activeTransporter.sendMail({
      from: gmailConfig.user
        ? `"${gmailConfig.senderName}" <${gmailConfig.user}>`
        : `"${gmailConfig.senderName}"`,
      to: normalizedEmail,
      subject: emailPayload.subject,
      text: emailPayload.text,
      html: emailPayload.html,
      headers: {
        "X-Entity-Ref-ID": `buyer-otp-${otpId}-${crypto.randomUUID()}`,
        "Auto-Submitted": "auto-generated",
      },
    });
  } catch (mailError) {
    // Roll back the stored OTP so cooldown isn't stuck if SMTP failed.
    await dbExecutor
      .query("DELETE FROM buyer_email_otps WHERE otp_id = ?", [otpId])
      .catch(() => {});
    const err = new Error(
      "Unable to send verification email right now. Please try again.",
    );
    err.status = 502;
    err.cause = mailError;
    throw err;
  } finally {
    if (
      createdInternalTransporter &&
      typeof activeTransporter?.close === "function"
    ) {
      activeTransporter.close();
    }
  }

  return {
    otpId,
    expiresAt: expiresAt.toISOString(),
    expiresInSeconds: OTP_TTL_SECONDS,
    resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
  };
}

export async function verifyBuyerOtp({
  email,
  purpose,
  otp,
  consume = false,
  dbExecutor = db.promise(),
  now = new Date(),
} = {}) {
  const normalizedEmail = normalizeEmail(email);
  const normalizedPurpose = String(purpose || "").trim().toLowerCase();
  const trimmedOtp = String(otp || "").trim();

  if (!/^\d{6}$/.test(trimmedOtp)) {
    const err = new Error("Please enter the 6-digit OTP code.");
    err.status = 400;
    throw err;
  }

  await ensureBuyerOtpTable(dbExecutor);

  const [rows] = await dbExecutor.query(
    `SELECT otp_id, otp_hash, attempts, expires_at, verified_at, used_at
       FROM buyer_email_otps
      WHERE email = ? AND purpose = ? AND used_at IS NULL
      ORDER BY otp_id DESC
      LIMIT 1`,
    [normalizedEmail, normalizedPurpose],
  );

  if (rows.length === 0) {
    const err = new Error(
      "No active OTP found. Please generate a new verification code.",
    );
    err.status = 400;
    throw err;
  }

  const record = rows[0];
  if (new Date(record.expires_at).getTime() <= now.getTime()) {
    await dbExecutor.query(
      "UPDATE buyer_email_otps SET used_at = CURRENT_TIMESTAMP WHERE otp_id = ?",
      [record.otp_id],
    );
    const err = new Error(
      "This OTP has expired (5-minute limit). Please generate a new code.",
    );
    err.status = 400;
    throw err;
  }

  if (Number(record.attempts || 0) >= OTP_MAX_ATTEMPTS) {
    await dbExecutor.query(
      "UPDATE buyer_email_otps SET used_at = CURRENT_TIMESTAMP WHERE otp_id = ?",
      [record.otp_id],
    );
    const err = new Error(
      "Too many incorrect OTP attempts. Please generate a new code.",
    );
    err.status = 429;
    throw err;
  }

  const matches = verifyOtpHash(
    normalizedEmail,
    normalizedPurpose,
    trimmedOtp,
    record.otp_hash,
  );

  if (!matches) {
    const nextAttempts = Number(record.attempts || 0) + 1;
    await dbExecutor.query(
      "UPDATE buyer_email_otps SET attempts = ? WHERE otp_id = ?",
      [nextAttempts, record.otp_id],
    );
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts);
    const err = new Error(
      remaining > 0
        ? `Incorrect OTP code. ${remaining} attempt(s) remaining.`
        : "Too many incorrect OTP attempts. Please generate a new code.",
    );
    err.status = 400;
    throw err;
  }

  if (consume) {
    await dbExecutor.query(
      `UPDATE buyer_email_otps
          SET verified_at = COALESCE(verified_at, CURRENT_TIMESTAMP),
              used_at = CURRENT_TIMESTAMP
        WHERE otp_id = ?`,
      [record.otp_id],
    );
  } else {
    await dbExecutor.query(
      `UPDATE buyer_email_otps
          SET verified_at = CURRENT_TIMESTAMP
        WHERE otp_id = ?`,
      [record.otp_id],
    );
  }

  return { otpId: record.otp_id };
}
