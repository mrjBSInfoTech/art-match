import test from "node:test";
import assert from "node:assert/strict";
import {
  OTP_TTL_MS,
  buildBuyerOtpEmail,
  createAndSendBuyerOtp,
  isValidEmailAddress,
  verifyBuyerOtp,
} from "./buyerOtp.js";

function createMockOtpDb() {
  let nextId = 1;
  const rows = [];

  return {
    rows,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, " ").trim();
      if (normalized.startsWith("CREATE TABLE")) {
        return [[]];
      }
      if (normalized.startsWith("SELECT otp_id, created_at FROM buyer_email_otps")) {
        const [email, purpose] = params;
        const found = rows
          .filter((r) => r.email === email && r.purpose === purpose && r.used_at === null)
          .sort((a, b) => b.otp_id - a.otp_id)
          .slice(0, 1);
        return [found];
      }
      if (normalized.startsWith("UPDATE buyer_email_otps SET used_at = CURRENT_TIMESTAMP WHERE email = ?")) {
        const [email, purpose] = params;
        for (const r of rows) {
          if (r.email === email && r.purpose === purpose && r.used_at === null) {
            r.used_at = new Date();
          }
        }
        return [{ affectedRows: 1 }];
      }
      if (normalized.startsWith("INSERT INTO buyer_email_otps")) {
        const [email, purpose, otp_hash, expires_at] = params;
        const record = {
          otp_id: nextId++,
          email,
          purpose,
          otp_hash,
          attempts: 0,
          verified_at: null,
          used_at: null,
          expires_at,
          created_at: new Date(),
        };
        rows.push(record);
        return [{ insertId: record.otp_id }];
      }
      if (normalized.startsWith("DELETE FROM buyer_email_otps WHERE otp_id = ?")) {
        const idx = rows.findIndex((r) => r.otp_id === params[0]);
        if (idx >= 0) rows.splice(idx, 1);
        return [{ affectedRows: 1 }];
      }
      if (normalized.startsWith("SELECT otp_id, otp_hash, attempts, expires_at")) {
        const [email, purpose] = params;
        const found = rows
          .filter((r) => r.email === email && r.purpose === purpose && r.used_at === null)
          .sort((a, b) => b.otp_id - a.otp_id)
          .slice(0, 1);
        return [found];
      }
      if (normalized.startsWith("UPDATE buyer_email_otps SET attempts = ?")) {
        const [attempts, otpId] = params;
        const r = rows.find((item) => item.otp_id === otpId);
        if (r) r.attempts = attempts;
        return [{ affectedRows: 1 }];
      }
      if (normalized.startsWith("UPDATE buyer_email_otps SET used_at = CURRENT_TIMESTAMP WHERE otp_id = ?")) {
        const r = rows.find((item) => item.otp_id === params[0]);
        if (r) r.used_at = new Date();
        return [{ affectedRows: 1 }];
      }
      if (normalized.startsWith("UPDATE buyer_email_otps SET verified_at = COALESCE")) {
        const r = rows.find((item) => item.otp_id === params[0]);
        if (r) {
          r.verified_at = r.verified_at || new Date();
          r.used_at = new Date();
        }
        return [{ affectedRows: 1 }];
      }
      if (normalized.startsWith("UPDATE buyer_email_otps SET verified_at = CURRENT_TIMESTAMP")) {
        const r = rows.find((item) => item.otp_id === params[0]);
        if (r) r.verified_at = new Date();
        return [{ affectedRows: 1 }];
      }
      throw new Error(`Unhandled mock SQL: ${normalized}`);
    },
  };
}

test("isValidEmailAddress validates proper emails and rejects malformed ones", () => {
  assert.equal(isValidEmailAddress("buyer@gmail.com"), true);
  assert.equal(isValidEmailAddress("user.name+tag@domain.co.ph"), true);
  assert.equal(isValidEmailAddress("bad@domain"), false);
  assert.equal(isValidEmailAddress("bad..user@gmail.com"), false);
  assert.equal(isValidEmailAddress("has space@gmail.com"), false);
});

test("buildBuyerOtpEmail labels password reset codes for admin and student accounts", () => {
  const email = buildBuyerOtpEmail({
    otp: "123456",
    purpose: "forgot_password",
    accountName: "student/seller",
    email: "student@example.com",
  });

  assert.match(email.text, /reset your ArtMatch student\/seller password/);
  assert.match(email.html, /reset your ArtMatch student\/seller password/);
});

test("createAndSendBuyerOtp sends a 6-digit OTP valid for 5 minutes and verifyBuyerOtp enforces expiry and code match", async () => {
  const mockDb = createMockOtpDb();
  const sentMails = [];
  const mockTransporter = {
    async sendMail(mail) {
      sentMails.push(mail);
      return { messageId: "otp-1" };
    },
  };

  const baseTime = new Date("2026-12-04T12:00:00.000Z");
  const result = await createAndSendBuyerOtp({
    email: "Buyer@Gmail.com",
    purpose: "register",
    recipientName: "Alex",
    dbExecutor: mockDb,
    transporter: mockTransporter,
    env: { GMAIL_USER: "artmatch@gmail.com", GMAIL_SENDER_NAME: "ArtMatch" },
    now: baseTime,
  });

  assert.equal(result.expiresInSeconds, 300);
  assert.equal(sentMails.length, 1);
  assert.equal(sentMails[0].to, "buyer@gmail.com");
  const otpMatch = sentMails[0].text.match(/Your OTP Code: (\d{6})/);
  assert.ok(otpMatch, "Email should contain a 6-digit OTP code");
  const otp = otpMatch[1];

  // Wrong code should fail and increment attempts
  await assert.rejects(
    verifyBuyerOtp({
      email: "buyer@gmail.com",
      purpose: "register",
      otp: otp === "000000" ? "111111" : "000000",
      dbExecutor: mockDb,
      now: new Date(baseTime.getTime() + 60_000),
    }),
    /Incorrect OTP code/,
  );

  // Correct code within 5 minutes succeeds
  const verified = await verifyBuyerOtp({
    email: "buyer@gmail.com",
    purpose: "register",
    otp,
    consume: true,
    dbExecutor: mockDb,
    now: new Date(baseTime.getTime() + 4 * 60_000),
  });
  assert.equal(verified.otpId, result.otpId);

  // Reusing consumed OTP fails
  await assert.rejects(
    verifyBuyerOtp({
      email: "buyer@gmail.com",
      purpose: "register",
      otp,
      dbExecutor: mockDb,
      now: new Date(baseTime.getTime() + 4 * 60_000 + 1000),
    }),
    /No active OTP found/,
  );
});

test("verifyBuyerOtp rejects OTP after 5 minutes", async () => {
  const mockDb = createMockOtpDb();
  let capturedOtp = "";
  const mockTransporter = {
    async sendMail(mail) {
      capturedOtp = mail.text.match(/Your OTP Code: (\d{6})/)[1];
      return { messageId: "otp-2" };
    },
  };

  const baseTime = new Date("2026-12-04T12:00:00.000Z");
  await createAndSendBuyerOtp({
    email: "forgot@gmail.com",
    purpose: "forgot_password",
    dbExecutor: mockDb,
    transporter: mockTransporter,
    env: { GMAIL_USER: "artmatch@gmail.com", GMAIL_SENDER_NAME: "ArtMatch" },
    now: baseTime,
  });

  await assert.rejects(
    verifyBuyerOtp({
      email: "forgot@gmail.com",
      purpose: "forgot_password",
      otp: capturedOtp,
      dbExecutor: mockDb,
      now: new Date(baseTime.getTime() + OTP_TTL_MS + 1000),
    }),
    /expired/,
  );
});
