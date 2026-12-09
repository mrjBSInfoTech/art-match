import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSystemAccessLogEmail,
  buildUserAccessEmail,
  getAccountLoginUrl,
  getSystemNotificationEmails,
  sendAccountAccessEmails,
} from "./accountAccessEmail.js";

test("getSystemNotificationEmails prioritizes SYSTEM_NOTIFICATION_EMAIL and falls back to GMAIL_USER", () => {
  assert.deepEqual(
    getSystemNotificationEmails({
      SYSTEM_NOTIFICATION_EMAIL: "mod1@artmatch.com, mod2@artmatch.com; MOD1@artmatch.com, invalid-email",
      GMAIL_USER: "fallback@gmail.com",
    }),
    ["mod1@artmatch.com", "mod2@artmatch.com"],
  );

  assert.deepEqual(
    getSystemNotificationEmails({
      MODERATION_ALERT_EMAIL: "alerts@artmatch.com",
      GMAIL_USER: "fallback@gmail.com",
    }),
    ["alerts@artmatch.com"],
  );

  assert.deepEqual(
    getSystemNotificationEmails({
      GMAIL_USER: "system@gmail.com",
    }),
    ["system@gmail.com"],
  );

  assert.deepEqual(getSystemNotificationEmails({}), []);
});

test("getAccountLoginUrl resolves role-specific public login paths", () => {
  assert.equal(
    getAccountLoginUrl("buyer", { PUBLIC_APP_URL: "https://artmatch.example.com/" }),
    "https://artmatch.example.com/buyer/login",
  );
  assert.equal(
    getAccountLoginUrl("seller", { FRONTEND_URL: "http://localhost:5173" }),
    "https://art-match-indol.vercel.app/seller/login",
  );
});

test("buildUserAccessEmail covers STRIKE, STRIKE_BAN, BAN, and UNBAN safely without XSS", () => {
  const strikeMail = buildUserAccessEmail({
    action: "STRIKE",
    role: "seller",
    accountName: "Jane <script>alert(1)</script>",
    username: "2316-02136C",
    strikes: 2,
    reason: "<b>Late shipment</b>",
  });
  assert.match(strikeMail.subject, /Account Strike Notice \(2\/3\)/);
  assert.ok(strikeMail.text.includes("strike 2 of 3"));
  assert.ok(strikeMail.text.includes("3 strikes will automatically ban"));
  assert.equal(strikeMail.html.includes("<script>"), false);
  assert.ok(strikeMail.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.equal(strikeMail.html.includes("<b>Late shipment</b>"), false);

  const strikeBanMail = buildUserAccessEmail({
    action: "STRIKE_BAN",
    role: "buyer",
    accountName: "John Doe",
    username: "johndoe",
    strikes: 3,
    reason: "Repeated chargeback abuse",
  });
  assert.match(strikeBanMail.subject, /Account Banned \(3rd Strike\)/);
  assert.ok(strikeBanMail.text.includes("reached strike 3 of 3 and has been banned"));

  const banMail = buildUserAccessEmail({
    action: "BAN",
    role: "buyer",
    accountName: "John Doe",
    username: "johndoe",
    reason: "Fraudulent activity",
  });
  assert.match(banMail.subject, /Account Ban Notice/);
  assert.ok(banMail.text.includes("has been banned by an administrator"));

  const unbanMail = buildUserAccessEmail({
    action: "UNBAN",
    role: "buyer",
    accountName: "John Doe",
    username: "johndoe",
    reason: "Appeal approved",
    loginUrl: "https://art-match-indol.vercel.app/buyer/login",
  });
  assert.match(unbanMail.subject, /Account Access Restored/);
  assert.ok(unbanMail.text.includes("https://art-match-indol.vercel.app/buyer/login"));
  assert.ok(unbanMail.html.includes("Sign In to ArtMatch"));
});

test("buildSystemAccessLogEmail formats complete moderation audit details", () => {
  const logEmail = buildSystemAccessLogEmail({
    action: "STRIKE_BAN",
    role: "seller",
    accountId: 42,
    accountName: "Jane Doe",
    username: "2316-02136C",
    userEmail: "jane@example.com",
    strikes: 3,
    isBanned: true,
    reason: "Counterfeit artwork listing",
    adminId: 7,
    adminUsername: "superadmin",
    adminName: "Rob Admin",
    adminPortalUrl: "https://art-match-indol.vercel.app/admin/manage/access",
  });

  assert.match(logEmail.subject, /^\[ArtMatch Log\] STRIKE_BAN \(3\/3\) - Seller 2316-02136C \[[A-F0-9]{6}\]$/);
  assert.ok(logEmail.text.includes("Account ID: 42"));
  assert.ok(logEmail.text.includes("Account Email: jane@example.com"));
  assert.ok(logEmail.text.includes("Current Strikes: 3 / 3"));
  assert.ok(logEmail.text.includes("Ban Status: Banned"));
  assert.ok(logEmail.text.includes("Performed By: Rob Admin @superadmin (ID: 7)"));
  assert.ok(logEmail.html.includes("https://art-match-indol.vercel.app/admin/manage/access"));
});

test("sendAccountAccessEmails sends isolated emails to both affected user and system inbox", async () => {
  const sentEmails = [];
  const mockDb = {
    async query(sql, params) {
      if (sql.includes("FROM student")) {
        return [[{
          account_id: params[0],
          username: "2316-02136C",
          first_name: "Jane",
          last_name: "Doe",
          email: "jane.doe@example.com",
        }]];
      }
      if (sql.includes("FROM admin")) {
        return [[{
          admin_id: params[0],
          username: "mod_admin",
          first_name: "Alex",
          last_name: "Mod",
          email: "alex@artmatch.com",
        }]];
      }
      return [[]];
    },
  };

  const mockTransporter = {
    async sendMail(mail) {
      sentEmails.push(mail);
      return { messageId: `msg-${sentEmails.length}` };
    },
  };

  const summary = await sendAccountAccessEmails({
    action: "STRIKE",
    role: "seller",
    accountId: 42,
    access: { strikes: 1, is_banned: false },
    reason: "Inappropriate listing description",
    adminId: 7,
    dbExecutor: mockDb,
    transporter: mockTransporter,
    env: {
      GMAIL_USER: "artmatch.system@gmail.com",
      GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
      GMAIL_SENDER_NAME: "ArtMatch",
    },
    logger: { warn: () => {} },
  });

  assert.equal(summary.mailerConfigured, true);
  assert.equal(summary.userEmailSent, true);
  assert.equal(summary.systemEmailSent, true);
  assert.equal(summary.systemEmailsSentCount, 1);
  assert.equal(sentEmails.length, 2);

  const userMail = sentEmails.find((m) => m.to === "jane.doe@example.com");
  const systemMail = sentEmails.find((m) => m.to === "artmatch.system@gmail.com");

  assert.ok(userMail);
  assert.ok(systemMail);
  assert.equal(userMail.cc, undefined);
  assert.equal(userMail.bcc, undefined);
  assert.equal(systemMail.cc, undefined);
  assert.equal(systemMail.bcc, undefined);

  // User email should not expose internal admin metadata
  assert.equal(userMail.text.includes("mod_admin"), false);
  assert.ok(userMail.text.includes("Inappropriate listing description"));

  // System email contains full audit metadata
  assert.ok(systemMail.subject.startsWith("[ArtMatch Log] STRIKE (1/3)"));
  assert.ok(systemMail.text.includes("Alex Mod @mod_admin (ID: 7)"));
  assert.ok(systemMail.text.includes("jane.doe@example.com"));
});

test("sendAccountAccessEmails sends system log even when user has no valid email", async () => {
  const sentEmails = [];
  const mockDb = {
    async query(sql) {
      if (sql.includes("FROM customer")) {
        return [[{
          account_id: 99,
          username: "buyer_no_email",
          first_name: "No",
          last_name: "Email",
          email: "",
        }]];
      }
      return [[]];
    },
  };

  const mockTransporter = {
    async sendMail(mail) {
      sentEmails.push(mail);
      return { messageId: "sys-1" };
    },
  };

  const summary = await sendAccountAccessEmails({
    action: "BAN",
    role: "buyer",
    accountId: 99,
    access: { strikes: 0, is_banned: true },
    reason: "Abusive chat messages",
    adminId: 3,
    dbExecutor: mockDb,
    transporter: mockTransporter,
    env: {
      GMAIL_USER: "artmatch.system@gmail.com",
      GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
    },
    logger: { warn: () => {} },
  });

  assert.equal(summary.userEmailSent, false);
  assert.equal(summary.userEmailSkippedReason, "no_valid_email");
  assert.equal(summary.systemEmailSent, true);
  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0].to, "artmatch.system@gmail.com");
  assert.ok(sentEmails[0].text.includes("Account Email: Not provided / invalid"));
});

test("sendAccountAccessEmails handles partial SMTP failure and unconfigured mailer gracefully", async () => {
  const mockDb = {
    async query(sql) {
      if (sql.includes("FROM customer")) {
        return [[{
          account_id: 12,
          username: "buyer12",
          first_name: "Ben",
          last_name: "Cruz",
          email: "ben@example.com",
        }]];
      }
      return [[]];
    },
  };

  const partialFailTransporter = {
    async sendMail(mail) {
      if (mail.to === "ben@example.com") {
        throw new Error("Recipient mailbox rejected");
      }
      return { messageId: "ok" };
    },
  };

  const partialSummary = await sendAccountAccessEmails({
    action: "UNBAN",
    role: "buyer",
    accountId: 12,
    access: { strikes: 2, is_banned: false },
    reason: "Verified appeal",
    adminId: 5,
    dbExecutor: mockDb,
    transporter: partialFailTransporter,
    env: {
      GMAIL_USER: "artmatch.system@gmail.com",
      GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
    },
    logger: { warn: () => {} },
  });

  assert.equal(partialSummary.userEmailSent, false);
  assert.equal(partialSummary.userEmailSkippedReason, "send_failed");
  assert.equal(partialSummary.systemEmailSent, true);

  const unconfiguredSummary = await sendAccountAccessEmails({
    action: "BAN",
    role: "buyer",
    accountId: 12,
    access: { strikes: 0, is_banned: true },
    dbExecutor: mockDb,
    env: {},
    logger: { warn: () => {} },
  });

  assert.equal(unconfiguredSummary.mailerConfigured, false);
  assert.equal(unconfiguredSummary.userEmailSent, false);
  assert.equal(unconfiguredSummary.userEmailSkippedReason, "mailer_not_configured");
  assert.equal(unconfiguredSummary.systemEmailSent, false);
  assert.equal(unconfiguredSummary.systemEmailSkippedReason, "mailer_not_configured");
});
