import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import {
  buildSemesterResetEmail,
  buildTemporaryPasswordFromLastName,
  createGmailTransporter,
  getGmailConfig,
  getSellerLoginUrl,
  isGmailConfigured,
  resetStudentPasswordsAndNotify,
} from "./semesterPasswordReset.js";

test("getSellerLoginUrl falls back to Vercel URL when env points to localhost or LAN IP", () => {
  assert.equal(
    getSellerLoginUrl({
      PUBLIC_APP_URL: "http://192.168.1.10:5173",
      FRONTEND_URL: "http://localhost:5173",
    }),
    "https://art-match-indol.vercel.app/admin/login",
  );
  assert.equal(
    getSellerLoginUrl({
      PUBLIC_APP_URL: "https://art-match-indol.vercel.app/",
    }),
    "https://art-match-indol.vercel.app/admin/login",
  );
  assert.equal(
    getSellerLoginUrl({
      EMAIL_APP_URL: "https://custom.artmatch.app/",
      PUBLIC_APP_URL: "http://192.168.1.10:5173",
    }),
    "https://custom.artmatch.app/admin/login",
  );
});

test("buildTemporaryPasswordFromLastName trims and uppercases the surname", () => {
  assert.equal(buildTemporaryPasswordFromLastName("  doe "), "DOE");
  assert.equal(buildTemporaryPasswordFromLastName("Dela Cruz"), "DELA CRUZ");
  assert.equal(buildTemporaryPasswordFromLastName(""), "");
});

test("buildSemesterResetEmail produces the exact required message, unique subject, and login link", () => {
  const email = buildSemesterResetEmail({
    studentNumber: "2316-02136C",
    lastName: "Doe",
    loginUrl: "https://art-match-indol.vercel.app/admin/login",
  });

  assert.equal(email.temporaryPassword, "DOE");
  assert.equal(
    email.subject,
    "ArtMatch - Semester Account Reset [2316-02136C]",
  );
  assert.equal(
    email.text,
    [
      "Your username is [2316-02136C] and your temporary password is [DOE]. You may change your password and keep it secured.",
      "",
      "Click the link below to log in to the system:",
      "https://art-match-indol.vercel.app/admin/login",
    ].join("\n"),
  );
  assert.ok(
    email.html.includes("https://art-match-indol.vercel.app/admin/login"),
  );
  assert.ok(email.html.includes("SEMESTER ACCOUNT RESET"));
  assert.ok(email.html.includes("Sign In to ArtMatch"));
  assert.ok(email.html.includes("Username (Student No.):"));
  assert.ok(email.html.includes("Temporary Password:"));
  assert.ok(email.html.includes("border: 1px solid #e2e8f0; border-radius: 12px;"));

  const xssEmail = buildSemesterResetEmail({
    studentNumber: "2316-<script>",
    lastName: "O'Connor",
    loginUrl: "https://art-match-indol.vercel.app/admin/login",
  });
  assert.equal(xssEmail.html.includes("<script>"), false);
  assert.ok(xssEmail.html.includes("&lt;script&gt;"));
  assert.ok(xssEmail.html.includes("O&#39;CONNOR"));
});

test("resetStudentPasswordsAndNotify hashes uppercase last name, flags must_change_password, and sends isolated non-threaded emails", async () => {
  const dbUpdates = [];
  const sentEmails = [];

  const mockDb = {
    async query(sql, params) {
      dbUpdates.push({ sql, params });
      return [{ affectedRows: 1 }];
    },
  };

  const mockTransporter = {
    async sendMail(mail) {
      if (mail.to === "broken@gmail.com") {
        throw new Error("Simulated SMTP failure");
      }
      sentEmails.push(mail);
      return { messageId: "test-id" };
    },
  };

  const summary = await resetStudentPasswordsAndNotify({
    students: [
      {
        student_id: 1,
        student_number: "2316-02136C",
        last_name: "Doe",
        email: "jane.doe@gmail.com",
      },
      {
        student_id: 2,
        student_number: "2316-02137C",
        last_name: "Santos",
        email: "",
      },
      {
        student_id: 3,
        student_number: "2316-02138C",
        last_name: "Reyes",
        email: "broken@gmail.com",
      },
      {
        student_id: 4,
        student_number: "2316-02139C",
        last_name: "Cruz",
        email: "juan.cruz@gmail.com",
      },
    ],
    dbExecutor: mockDb,
    transporter: mockTransporter,
    env: {
      GMAIL_USER: "artmatch@gmail.com",
      GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
      GMAIL_SENDER_NAME: "ArtMatch",
    },
    loginUrl: "https://art-match-indol.vercel.app/admin/login",
    logger: { warn: () => {} },
  });

  assert.equal(summary.totalStudents, 4);
  assert.equal(summary.passwordsReset, 4);
  assert.equal(summary.emailsSent, 2);
  assert.equal(summary.skippedNoEmail, 1);
  assert.equal(summary.emailsFailed, 1);

  assert.equal(dbUpdates.length, 4);
  const updateById = new Map(dbUpdates.map((u) => [u.params[1], u]));
  assert.ok(updateById.get(1).sql.includes("must_change_password = 1"));
  assert.equal(await bcrypt.compare("DOE", updateById.get(1).params[0]), true);
  assert.equal(await bcrypt.compare("SANTOS", updateById.get(2).params[0]), true);
  assert.equal(await bcrypt.compare("CRUZ", updateById.get(4).params[0]), true);

  assert.equal(sentEmails.length, 2);
  const janeMail = sentEmails.find((m) => m.to === "jane.doe@gmail.com");
  const juanMail = sentEmails.find((m) => m.to === "juan.cruz@gmail.com");

  assert.ok(janeMail);
  assert.ok(juanMail);

  // Each email is strictly single-recipient with unique subject & anti-threading header
  assert.equal(janeMail.cc, undefined);
  assert.equal(janeMail.bcc, undefined);
  assert.notEqual(janeMail.subject, juanMail.subject);
  assert.ok(janeMail.headers?.["X-Entity-Ref-ID"]);
  assert.ok(juanMail.headers?.["X-Entity-Ref-ID"]);
  assert.notEqual(
    janeMail.headers["X-Entity-Ref-ID"],
    juanMail.headers["X-Entity-Ref-ID"],
  );

  // Student A's email only contains Student A's credentials, never Student B's
  assert.ok(
    janeMail.text.includes(
      "Your username is [2316-02136C] and your temporary password is [DOE].",
    ),
  );
  assert.equal(janeMail.text.includes("2316-02139C"), false);
  assert.equal(janeMail.text.includes("juan.cruz@gmail.com"), false);
});

test("createGmailTransporter uses Brevo HTTPS API when BREVO_API_KEY is configured", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    return {
      ok: true,
      status: 201,
      json: async () => ({ messageId: "<brevo-msg-1>" }),
    };
  });

  const env = {
    BREVO_API_KEY: "xkeysib-test-key",
    GMAIL_USER: "artmatch@gmail.com",
    GMAIL_SENDER_NAME: "ArtMatch",
  };
  assert.equal(getGmailConfig(env).provider, "brevo");
  assert.equal(isGmailConfigured(env), true);

  const transporter = createGmailTransporter(env);
  const result = await transporter.sendMail({
    from: '"ArtMatch" <artmatch@gmail.com>',
    to: "buyer@gmail.com",
    subject: "ArtMatch - Registration Verification Code [ABC123]",
    text: "Your OTP Code: 123456",
    html: "<p>123456</p>",
    headers: {
      "X-Entity-Ref-ID": "buyer-otp-1",
      "Auto-Submitted": "auto-generated",
    },
  });

  assert.equal(result.messageId, "<brevo-msg-1>");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(calls[0].options.headers["api-key"], "xkeysib-test-key");
  const body = JSON.parse(calls[0].options.body);
  assert.deepEqual(body.sender, { name: "ArtMatch", email: "artmatch@gmail.com" });
  assert.deepEqual(body.to, [{ email: "buyer@gmail.com" }]);
  assert.equal(body.textContent, "Your OTP Code: 123456");
  assert.equal(body.htmlContent, "<p>123456</p>");
  assert.deepEqual(body.headers, { "X-Entity-Ref-ID": "buyer-otp-1" });
});

test("createGmailTransporter uses HTTPS webhook when EMAIL_WEBHOOK_URL is configured", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ ok: true, messageId: "gas-1" }),
    };
  });

  const env = {
    EMAIL_WEBHOOK_URL: "https://script.google.com/macros/s/test-deploy/exec",
    EMAIL_WEBHOOK_SECRET: "top-secret",
    GMAIL_SENDER_NAME: "ArtMatch",
  };
  assert.equal(getGmailConfig(env).provider, "webhook");
  assert.equal(isGmailConfigured(env), true);

  const transporter = createGmailTransporter(env);
  const result = await transporter.sendMail({
    from: '"ArtMatch" <artmatch@gmail.com>',
    to: "buyer@gmail.com",
    subject: "OTP",
    text: "123456",
    html: "<p>123456</p>",
  });

  assert.equal(result.messageId, "gas-1");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, env.EMAIL_WEBHOOK_URL);
  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.secret, "top-secret");
  assert.equal(body.to, "buyer@gmail.com");
  assert.equal(body.subject, "OTP");
});
