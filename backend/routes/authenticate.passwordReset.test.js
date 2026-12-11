import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import db from "../database/db.js";
import authenticateRoutes from "./authenticate.js";

test("password reset request accepts account identifier and email without revealing account existence", async (t) => {
  const originalQuery = db.query;
  const app = express();
  app.use(express.json());
  app.use("/api/authenticate", authenticateRoutes);

  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    db.query = originalQuery;
    await new Promise((resolve) => server.close(resolve));
  });

  db.query = (_sql, _values, callback) => {
    queueMicrotask(() => callback(null, [], []));
    return {};
  };

  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/api/authenticate/forgot-password/send-otp`,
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