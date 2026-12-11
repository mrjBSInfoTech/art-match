import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import db from "../database/db.js";
import { getJwtSecret } from "../utils/jwtSecret.js";
import authenticateRoutes from "./authenticate.js";

async function startTestServer(t) {
  const app = express();
  app.use(express.json());
  app.use("/api/authenticate", authenticateRoutes);

  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });
  return `http://127.0.0.1:${server.address().port}`;
}

test("password reset request accepts account identifier and email without revealing account existence", async (t) => {
  const originalQuery = db.query;
  const baseUrl = await startTestServer(t);
  t.after(() => {
    db.query = originalQuery;
  });

  db.query = (_sql, _values, callback) => {
    queueMicrotask(() => callback(null, [], []));
    return {};
  };

  const response = await fetch(
    `${baseUrl}/api/authenticate/forgot-password/send-otp`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: "unknown-account",
        email: "unknown@example.com",
      }),
    },
  );
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.match(payload.message, /If those details match an active account/);
  assert.equal(payload.expiresInSeconds, 300);
  assert.equal(payload.resendCooldownSeconds, 30);
});

test("expired student account cannot trigger a password reset OTP email", async (t) => {
  const originalQuery = db.query;
  const baseUrl = await startTestServer(t);
  const executedSql = [];
  t.after(() => {
    db.query = originalQuery;
  });

  db.query = (sql, _values, callback) => {
    executedSql.push(sql);
    if (sql.includes("FROM student")) {
      queueMicrotask(() =>
        callback(
          null,
          [
            {
              student_id: 101,
              first_name: "ExpiredStudent",
              is_expired: 1,
              is_banned: 0,
            },
          ],
          [],
        ),
      );
      return {};
    }
    queueMicrotask(() => callback(null, [], []));
    return {};
  };

  const response = await fetch(
    `${baseUrl}/api/authenticate/forgot-password/send-otp`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: "2026-99999",
        email: "expired.student@example.com",
      }),
    },
  );
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.match(payload.message, /If those details match an active account/);
  assert.equal(
    executedSql.some((sql) => sql.includes("buyer_email_otps")),
    false,
  );
});

test("expired student account is rejected during OTP verification", async (t) => {
  const originalQuery = db.query;
  const baseUrl = await startTestServer(t);
  t.after(() => {
    db.query = originalQuery;
  });

  db.query = (sql, _values, callback) => {
    if (sql.includes("FROM student")) {
      queueMicrotask(() =>
        callback(
          null,
          [
            {
              student_id: 101,
              first_name: "ExpiredStudent",
              is_expired: 1,
              is_banned: 0,
            },
          ],
          [],
        ),
      );
      return {};
    }
    queueMicrotask(() => callback(null, [], []));
    return {};
  };

  const response = await fetch(
    `${baseUrl}/api/authenticate/forgot-password/verify-otp`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: "2026-99999",
        email: "expired.student@example.com",
        otp: "123456",
      }),
    },
  );
  const payload = await response.json();

  assert.equal(response.status, 400);
  assert.match(payload.message, /invalid/i);
});

test("expired student account is rejected during final password reset and rolls back", async (t) => {
  const originalPromise = db.promise;
  const baseUrl = await startTestServer(t);
  let rolledBack = false;
  let updatedStudent = false;
  let released = false;

  t.after(() => {
    db.promise = originalPromise;
  });

  const fakeConnection = {
    async beginTransaction() {},
    async query(sql) {
      if (sql.includes("FROM buyer_email_otps")) {
        return [[{ otp_id: 55, verified_at: new Date(), used_at: null }], []];
      }
      if (sql.includes("FROM student")) {
        return [[{ student_id: 101, is_expired: 1 }], []];
      }
      if (sql.includes("UPDATE student")) {
        updatedStudent = true;
      }
      return [[], []];
    },
    async rollback() {
      rolledBack = true;
    },
    async commit() {
      throw new Error("Should not commit for an expired student");
    },
    release() {
      released = true;
    },
  };

  db.promise = () => ({
    async query() {
      return [[], []];
    },
    async getConnection() {
      return fakeConnection;
    },
  });

  const resetToken = jwt.sign(
    {
      purpose: "management_account_password_reset",
      account_type: "seller",
      account_id: 101,
      email: "expired.student@example.com",
      otp_id: 55,
    },
    getJwtSecret(),
    { expiresIn: "10m", algorithm: "HS256" },
  );

  const response = await fetch(
    `${baseUrl}/api/authenticate/forgot-password/reset`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        resetToken,
        newPassword: "NewStrongPassword123!",
      }),
    },
  );
  const payload = await response.json();

  assert.equal(response.status, 403);
  assert.match(payload.message, /expired/i);
  assert.equal(rolledBack, true);
  assert.equal(updatedStudent, false);
  assert.equal(released, true);
});
