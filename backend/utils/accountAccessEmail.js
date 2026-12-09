import crypto from "node:crypto";
import db from "../database/db.js";
import {
  createGmailTransporter,
  getGmailConfig,
  isGmailConfigured,
} from "./semesterPasswordReset.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_APP_URL = "https://art-match-indol.vercel.app";
const DEFAULT_SEND_TIMEOUT_MS = 8000;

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

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isValidEmail(value) {
  const trimmed = String(value || "").trim();
  return Boolean(trimmed && EMAIL_PATTERN.test(trimmed));
}

function formatDisplayName(record, fallback = "ArtMatch User") {
  const fullName = [record?.first_name, record?.last_name]
    .map((part) => String(part || "").trim())
    .filter(Boolean)
    .join(" ");
  return fullName || String(record?.username || "").trim() || fallback;
}

function formatTimestamp(date) {
  const safeDate = date instanceof Date && !Number.isNaN(date.getTime())
    ? date
    : new Date();
  const manila = new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(safeDate);
  return {
    manila: `${manila} (PHT)`,
    iso: safeDate.toISOString(),
  };
}

function normalizeAction(action) {
  const normalized = String(action || "").trim().toUpperCase();
  if (["STRIKE", "STRIKE_BAN", "BAN", "UNBAN"].includes(normalized)) {
    return normalized;
  }
  return "STRIKE";
}

function sendMailWithTimeout(transporter, mailOptions, timeoutMs) {
  const effectiveTimeout = Number(timeoutMs);
  if (!Number.isFinite(effectiveTimeout) || effectiveTimeout <= 0) {
    return transporter.sendMail(mailOptions);
  }

  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error(`SMTP send timed out after ${effectiveTimeout}ms`));
    }, effectiveTimeout);
  });

  return Promise.race([
    Promise.resolve().then(() => transporter.sendMail(mailOptions)),
    timeoutPromise,
  ]).finally(() => {
    clearTimeout(timerId);
  });
}

export function getPublicAppBaseUrl(env = process.env) {
  const explicitEmailUrl = String(env.EMAIL_APP_URL || "").trim();
  if (explicitEmailUrl) {
    return explicitEmailUrl.replace(/\/+$/, "");
  }

  const candidates = [env.PUBLIC_APP_URL, env.FRONTEND_URL]
    .map((value) => String(value || "").trim())
    .filter(Boolean);

  const publicCandidate = candidates.find((url) => !isLocalOrPrivateUrl(url));
  return (publicCandidate || DEFAULT_APP_URL).replace(/\/+$/, "");
}

export function getAccountLoginUrl(role, env = process.env) {
  const baseUrl = getPublicAppBaseUrl(env);
  const path = String(role || "").toLowerCase() === "seller"
    ? "/seller/login"
    : "/buyer/login";
  return `${baseUrl}${path}`;
}

export function getSystemNotificationEmails(env = process.env) {
  const configuredRaw = String(
    env.SYSTEM_NOTIFICATION_EMAIL || env.MODERATION_ALERT_EMAIL || "",
  ).trim();

  const candidates = configuredRaw
    ? configuredRaw.split(/[;,]+/)
    : [getGmailConfig(env).user];

  const seen = new Set();
  const validEmails = [];

  for (const raw of candidates) {
    const email = String(raw || "").trim();
    const key = email.toLowerCase();
    if (!email || !isValidEmail(email) || seen.has(key)) continue;
    seen.add(key);
    validEmails.push(email);
  }

  return validEmails;
}

export function buildUserAccessEmail({
  action,
  role = "buyer",
  accountName = "",
  username = "",
  strikes = 0,
  reason = "",
  occurredAt = new Date(),
  loginUrl = "",
} = {}) {
  const normalizedAction = normalizeAction(action);
  const roleLabel = String(role || "").toLowerCase() === "seller" ? "Seller" : "Buyer";
  const strikeCount = Math.max(0, Math.min(3, Number(strikes) || 0));
  const greetingName = String(accountName || username || "").trim();
  const greeting = greetingName ? `Hello ${greetingName},` : "Hello,";
  const cleanReason =
    String(reason || "").trim() ||
    (normalizedAction === "STRIKE" || normalizedAction === "STRIKE_BAN"
      ? "Policy violation"
      : "No reason provided");
  const timestamp = formatTimestamp(occurredAt);
  const refTag = crypto.randomBytes(3).toString("hex").toUpperCase();

  let badgeLabel;
  let badgeBg;
  let badgeColor;
  let heading;
  let summaryLine;
  let nextSteps;
  let subject;

  if (normalizedAction === "STRIKE") {
    badgeLabel = `STRIKE ${strikeCount} OF 3`;
    badgeBg = "#fef3c7";
    badgeColor = "#92400e";
    heading = `Account Strike Notice (${strikeCount} of 3)`;
    summaryLine = `Your ArtMatch ${roleLabel} account has received strike ${strikeCount} of 3.`;
    nextSteps =
      "Please review and follow ArtMatch community guidelines. Receiving 3 strikes will automatically ban your account from accessing the platform.";
    subject = `ArtMatch - Account Strike Notice (${strikeCount}/3) [${refTag}]`;
  } else if (normalizedAction === "STRIKE_BAN") {
    badgeLabel = "ACCOUNT BANNED (3/3 STRIKES)";
    badgeBg = "#fee2e2";
    badgeColor = "#991b1b";
    heading = "Account Banned After Reaching 3 Strikes";
    summaryLine = `Your ArtMatch ${roleLabel} account has reached strike ${strikeCount || 3} of 3 and has been banned.`;
    nextSteps =
      "Your access to ArtMatch is currently restricted. If you believe this decision was made in error, please contact ArtMatch support to appeal.";
    subject = `ArtMatch - Account Banned (3rd Strike) [${refTag}]`;
  } else if (normalizedAction === "BAN") {
    badgeLabel = "ACCOUNT BANNED";
    badgeBg = "#fee2e2";
    badgeColor = "#991b1b";
    heading = "Account Ban Notice";
    summaryLine = `Your ArtMatch ${roleLabel} account has been banned by an administrator.`;
    nextSteps =
      "Your access to ArtMatch is currently restricted. If you believe this decision was made in error, please contact ArtMatch support to appeal.";
    subject = `ArtMatch - Account Ban Notice [${refTag}]`;
  } else {
    badgeLabel = "ACCOUNT RESTORED";
    badgeBg = "#dcfce7";
    badgeColor = "#166534";
    heading = "Account Ban Lifted";
    summaryLine = `Your ArtMatch ${roleLabel} account ban has been lifted and your access has been restored.`;
    nextSteps = loginUrl
      ? `You can now sign back in to your account here: ${loginUrl}`
      : "You can now sign back in to your ArtMatch account.";
    subject = `ArtMatch - Account Access Restored [${refTag}]`;
  }

  const textLines = [
    greeting,
    "",
    summaryLine,
    "",
    `Account Type: ${roleLabel}`,
    ...(username ? [`Username / ID: ${username}`] : []),
    ...(normalizedAction === "STRIKE" || normalizedAction === "STRIKE_BAN"
      ? [`Current Strikes: ${strikeCount} of 3`]
      : []),
    `Reason: ${cleanReason}`,
    `Date & Time: ${timestamp.manila}`,
    "",
    nextSteps,
    "",
    "— ArtMatch Moderation Team",
  ];

  const safeLoginUrl = String(loginUrl || "").trim();
  const loginButtonHtml =
    normalizedAction === "UNBAN" && safeLoginUrl
      ? `
        <p style="margin: 20px 0 0;">
          <a href="${escapeHtml(safeLoginUrl)}" style="display: inline-block; padding: 10px 18px; background: #ef3340; color: #ffffff; text-decoration: none; font-weight: 700; border-radius: 8px;">
            Sign In to ArtMatch
          </a>
        </p>
      `
      : "";

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; color: #1e293b; line-height: 1.6; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <div style="margin-bottom: 14px;">
        <span style="display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.06em; background: ${badgeBg}; color: ${badgeColor};">
          ${escapeHtml(badgeLabel)}
        </span>
      </div>
      <h2 style="margin: 0 0 12px; color: #0f172a; font-size: 20px;">${escapeHtml(heading)}</h2>
      <p style="margin: 0 0 12px;">${escapeHtml(greeting)}</p>
      <p style="margin: 0 0 18px;">${escapeHtml(summaryLine)}</p>
      <div style="padding: 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin: 0 0 18px; font-size: 14px;">
        <p style="margin: 0 0 6px;"><strong>Account Type:</strong> ${escapeHtml(roleLabel)}</p>
        ${username ? `<p style="margin: 0 0 6px;"><strong>Username / ID:</strong> ${escapeHtml(username)}</p>` : ""}
        ${normalizedAction === "STRIKE" || normalizedAction === "STRIKE_BAN" ? `<p style="margin: 0 0 6px;"><strong>Current Strikes:</strong> ${strikeCount} of 3</p>` : ""}
        <p style="margin: 0 0 6px;"><strong>Reason:</strong> ${escapeHtml(cleanReason)}</p>
        <p style="margin: 0;"><strong>Date &amp; Time:</strong> ${escapeHtml(timestamp.manila)}</p>
      </div>
      <p style="margin: 0; font-size: 14px; color: #475569;">${escapeHtml(nextSteps)}</p>
      ${loginButtonHtml}
      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 22px 0 12px;" />
      <p style="margin: 0; font-size: 12px; color: #94a3b8;">
        This is an automated notice from ArtMatch Account Moderation. Reference: ${escapeHtml(refTag)}
      </p>
    </div>
  `.trim();

  return {
    subject,
    text: textLines.join("\n"),
    html,
    refTag,
  };
}

export function buildSystemAccessLogEmail({
  action,
  role = "buyer",
  accountId,
  accountName = "",
  username = "",
  userEmail = "",
  strikes = 0,
  isBanned = false,
  reason = "",
  adminId = null,
  adminUsername = "",
  adminName = "",
  occurredAt = new Date(),
  adminPortalUrl = "",
} = {}) {
  const normalizedAction = normalizeAction(action);
  const roleLabel = String(role || "").toLowerCase() === "seller" ? "Seller" : "Buyer";
  const strikeCount = Math.max(0, Math.min(3, Number(strikes) || 0));
  const cleanReason =
    String(reason || "").trim() ||
    (normalizedAction === "STRIKE" || normalizedAction === "STRIKE_BAN"
      ? "Policy violation"
      : "No reason provided");
  const timestamp = formatTimestamp(occurredAt);
  const refTag = crypto.randomBytes(3).toString("hex").toUpperCase();
  const identifier = String(username || "").trim() || `#${accountId ?? "unknown"}`;

  const actionTag =
    normalizedAction === "STRIKE"
      ? `STRIKE (${strikeCount}/3)`
      : normalizedAction === "STRIKE_BAN"
        ? `STRIKE_BAN (${strikeCount || 3}/3)`
        : normalizedAction;

  const subject = `[ArtMatch Log] ${actionTag} - ${roleLabel} ${identifier} [${refTag}]`;

  const actorDisplay = adminId
    ? [adminName, adminUsername ? `@${adminUsername}` : "", `(ID: ${adminId})`]
        .filter(Boolean)
        .join(" ")
    : "System";

  const statusDisplay = isBanned ? "Banned" : "Active";
  const emailDisplay = isValidEmail(userEmail)
    ? String(userEmail).trim()
    : "Not provided / invalid";

  const rows = [
    ["Action", actionTag],
    ["Date & Time (PHT)", timestamp.manila],
    ["Timestamp (UTC)", timestamp.iso],
    ["Account Role", roleLabel],
    ["Account ID", String(accountId ?? "N/A")],
    ["Account Name", accountName || "N/A"],
    ["Username / Student No.", username || "N/A"],
    ["Account Email", emailDisplay],
    ["Current Strikes", `${strikeCount} / 3`],
    ["Ban Status", statusDisplay],
    ["Reason", cleanReason],
    ["Performed By", actorDisplay],
  ];

  const textLines = [
    `ArtMatch Moderation Log — ${actionTag}`,
    "=".repeat(44),
    ...rows.map(([label, value]) => `${label}: ${value}`),
    ...(adminPortalUrl ? ["", `Review Account Access: ${adminPortalUrl}`] : []),
    "",
    `Reference ID: ${refTag}`,
  ];

  const tableRowsHtml = rows
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-weight: 600; width: 38%; vertical-align: top;">${escapeHtml(label)}</td>
          <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; color: #0f172a; vertical-align: top; word-break: break-word;">${escapeHtml(value)}</td>
        </tr>
      `.trim(),
    )
    .join("");

  const safePortalUrl = String(adminPortalUrl || "").trim();
  const portalLinkHtml = safePortalUrl
    ? `
      <p style="margin: 18px 0 0;">
        <a href="${escapeHtml(safePortalUrl)}" style="color: #ef3340; font-weight: 700;">
          Open Admin Account Access Logs
        </a>
      </p>
    `
    : "";

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; color: #1e293b; line-height: 1.5; max-width: 620px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <h2 style="margin: 0 0 6px; color: #0f172a; font-size: 18px;">ArtMatch Strike &amp; Ban System Log</h2>
      <p style="margin: 0 0 16px; font-size: 13px; color: #64748b;">
        Recorded moderation event: <strong>${escapeHtml(actionTag)}</strong>
      </p>
      <table style="width: 100%; border-collapse: collapse; font-size: 13px; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
        <tbody>
          ${tableRowsHtml}
        </tbody>
      </table>
      ${portalLinkHtml}
      <p style="margin: 16px 0 0; font-size: 12px; color: #94a3b8;">
        Automated system audit email from ArtMatch. Reference: ${escapeHtml(refTag)}
      </p>
    </div>
  `.trim();

  return {
    subject,
    text: textLines.join("\n"),
    html,
    refTag,
  };
}

async function fetchAccountContact(role, accountId, dbExecutor) {
  const normalizedRole = String(role || "").toLowerCase();
  const sql =
    normalizedRole === "seller"
      ? `SELECT student_id AS account_id, student_number AS username, first_name, last_name, email
         FROM student
         WHERE student_id = ?
         LIMIT 1`
      : `SELECT customer_id AS account_id, username, first_name, last_name, email
         FROM customer
         WHERE customer_id = ?
         LIMIT 1`;

  const [rows] = await dbExecutor.query(sql, [accountId]);
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function fetchAdminContact(adminId, dbExecutor) {
  if (!adminId) return null;
  const [rows] = await dbExecutor.query(
    `SELECT admin_id, username, first_name, last_name, email
     FROM admin
     WHERE admin_id = ?
     LIMIT 1`,
    [adminId],
  );
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

export async function sendAccountAccessEmails({
  action,
  role,
  accountId,
  access = {},
  reason = "",
  adminId = null,
  dbExecutor = db.promise(),
  transporter = null,
  env = process.env,
  now = new Date(),
  sendTimeoutMs = DEFAULT_SEND_TIMEOUT_MS,
  logger = console,
} = {}) {
  const normalizedAction = normalizeAction(action);
  const gmailConfig = getGmailConfig(env);
  const createdInternalTransporter =
    transporter === null && isGmailConfigured(env);
  const activeTransporter =
    transporter !== null
      ? transporter
      : createdInternalTransporter
        ? createGmailTransporter(env)
        : null;

  const summary = {
    action: normalizedAction,
    mailerConfigured: Boolean(activeTransporter),
    userEmailSent: false,
    userEmailSkippedReason: null,
    systemEmailSent: false,
    systemEmailsSentCount: 0,
    systemEmailSkippedReason: null,
  };

  if (!activeTransporter) {
    summary.userEmailSkippedReason = "mailer_not_configured";
    summary.systemEmailSkippedReason = "mailer_not_configured";
    logger.warn(
      `Account access email skipped for ${normalizedAction} (${role} #${accountId}): Gmail SMTP is not configured.`,
    );
    return summary;
  }

  let accountRecord = null;
  let adminRecord = null;

  try {
    [accountRecord, adminRecord] = await Promise.all([
      fetchAccountContact(role, accountId, dbExecutor).catch((lookupError) => {
        logger.warn(
          `Unable to look up ${role} #${accountId} contact for access email:`,
          lookupError?.message || lookupError,
        );
        return null;
      }),
      fetchAdminContact(adminId, dbExecutor).catch((lookupError) => {
        logger.warn(
          `Unable to look up admin #${adminId} contact for access log email:`,
          lookupError?.message || lookupError,
        );
        return null;
      }),
    ]);

    const fromHeader = gmailConfig.user
      ? `"${gmailConfig.senderName}" <${gmailConfig.user}>`
      : `"${gmailConfig.senderName}"`;

    const accountName = formatDisplayName(accountRecord, "");
    const username = String(accountRecord?.username || "").trim();
    const userEmail = String(accountRecord?.email || "").trim();
    const strikes = Number(access?.strikes) || 0;
    const isBanned = Boolean(access?.is_banned);
    const adminName = adminRecord ? formatDisplayName(adminRecord, "") : "";
    const adminUsername = String(adminRecord?.username || "").trim();

    const loginUrl = getAccountLoginUrl(role, env);
    const adminPortalUrl = `${getPublicAppBaseUrl(env)}/admin/manage/access`;
    const systemRecipients = getSystemNotificationEmails(env);

    const tasks = [];

    // 1. Affected user notification email
    if (isValidEmail(userEmail)) {
      const userPayload = buildUserAccessEmail({
        action: normalizedAction,
        role,
        accountName,
        username,
        strikes,
        reason,
        occurredAt: now,
        loginUrl,
      });

      tasks.push(
        sendMailWithTimeout(
          activeTransporter,
          {
            from: fromHeader,
            to: userEmail,
            subject: userPayload.subject,
            text: userPayload.text,
            html: userPayload.html,
            headers: {
              "X-Entity-Ref-ID": `access-user-${normalizedAction.toLowerCase()}-${role}-${accountId}-${crypto.randomUUID()}`,
              "Auto-Submitted": "auto-generated",
            },
          },
          sendTimeoutMs,
        )
          .then(() => {
            summary.userEmailSent = true;
          })
          .catch((mailError) => {
            summary.userEmailSkippedReason = "send_failed";
            logger.warn(
              `Unable to send ${normalizedAction} email to ${role} #${accountId} (${userEmail}):`,
              mailError?.message || mailError,
            );
          }),
      );
    } else {
      summary.userEmailSkippedReason = "no_valid_email";
    }

    // 2. System moderation log email(s)
    if (systemRecipients.length > 0) {
      const systemPayload = buildSystemAccessLogEmail({
        action: normalizedAction,
        role,
        accountId,
        accountName,
        username,
        userEmail,
        strikes,
        isBanned,
        reason,
        adminId,
        adminUsername,
        adminName,
        occurredAt: now,
        adminPortalUrl,
      });

      let systemFailures = 0;
      for (const systemEmail of systemRecipients) {
        tasks.push(
          sendMailWithTimeout(
            activeTransporter,
            {
              from: fromHeader,
              to: systemEmail,
              subject: systemPayload.subject,
              text: systemPayload.text,
              html: systemPayload.html,
              headers: {
                "X-Entity-Ref-ID": `access-system-${normalizedAction.toLowerCase()}-${role}-${accountId}-${crypto.randomUUID()}`,
                "Auto-Submitted": "auto-generated",
              },
            },
            sendTimeoutMs,
          )
            .then(() => {
              summary.systemEmailsSentCount += 1;
              summary.systemEmailSent = true;
            })
            .catch((mailError) => {
              systemFailures += 1;
              logger.warn(
                `Unable to send ${normalizedAction} system log email to ${systemEmail}:`,
                mailError?.message || mailError,
              );
            }),
        );
      }

      await Promise.all(tasks);
      if (!summary.systemEmailSent && systemFailures > 0) {
        summary.systemEmailSkippedReason = "send_failed";
      }
    } else {
      summary.systemEmailSkippedReason = "no_system_email";
      await Promise.all(tasks);
    }
  } finally {
    if (
      createdInternalTransporter &&
      typeof activeTransporter?.close === "function"
    ) {
      activeTransporter.close();
    }
  }

  return summary;
}
