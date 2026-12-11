import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import db from "../database/db.js";
import { logAudit } from "../utils/auditLogger.js";
import {
  getAuthCookieOptions,
  authRateLimiter,
} from "../utils/authCookies.js";
import { getJwtSecret } from "../utils/jwtSecret.js";
import {
  createAndSendBuyerOtp,
  ensureBuyerOtpTable,
  isValidEmailAddress,
  normalizeEmail,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_SECONDS,
  verifyBuyerOtp,
} from "../utils/buyerOtp.js";

const router = express.Router();
const PASSWORD_RESET_PURPOSE = "admin_seller_forgot_password";

const queryRows = (sql, values) =>
  new Promise((resolve, reject) => {
    db.query(sql, values, (error, rows) => {
      if (error) return reject(error);
      resolve(rows);
    });
  });

const recordLogin = (details) => {
  logAudit(details).catch((error) =>
    console.error("Unable to record login audit:", error.message),
  );
};

const findManagementAccounts = async (identifier, email) => {
  const [admins, students] = await Promise.all([
    db
      .promise()
      .query(
        `SELECT a.admin_id, a.first_name,
                COALESCE(x.is_banned, FALSE) AS is_banned
           FROM admin a
           LEFT JOIN account_access x
             ON x.role = 'admin' AND x.account_id = a.admin_id
          WHERE a.username = ? AND LOWER(a.email) = ?
          LIMIT 1`,
        [identifier, email],
      )
      .then(([rows]) => rows),
    db
      .promise()
      .query(
        `SELECT s.student_id, s.first_name,
                (s.expire_date <= CURRENT_TIMESTAMP) AS is_expired,
                COALESCE(x.is_banned, FALSE) AS is_banned
           FROM student s
           LEFT JOIN account_access x
             ON x.role = 'seller' AND x.account_id = s.student_id
          WHERE s.student_number = ? AND LOWER(s.email) = ?
          LIMIT 1`,
        [identifier, email],
      )
      .then(([rows]) => rows),
  ]);

  return [
    ...(admins || []).map((user) => ({ accountType: "admin", user })),
    ...(students || []).map((user) => ({ accountType: "seller", user })),
  ];
};

router.post("/login", authRateLimiter, async (req, res) => {
  const identifier =
    typeof req.body?.identifier === "string" ? req.body.identifier.trim() : "";
  const password = req.body?.password;

  if (!identifier || typeof password !== "string" || !password) {
    return res
      .status(400)
      .json({ message: "Username or student number and password are required" });
  }

  try {
    const [admins, students] = await Promise.all([
      queryRows(
        `SELECT a.admin_id, a.username, a.password, a.first_name, a.last_name,
                a.email, a.image, a.password_changed, ar.role, ar.can_add,
                ar.can_edit, ar.can_delete, ar.can_promote, ar.can_demote,
                ar.created_at, ar.updated_at,
                COALESCE(x.is_banned, FALSE) AS is_banned
         FROM admin a
         LEFT JOIN admin_role ar ON a.admin_id = ar.admin_id
         LEFT JOIN account_access x
           ON x.role = 'admin' AND x.account_id = a.admin_id
         WHERE a.username = ?`,
        [identifier],
      ),
      queryRows(
        `SELECT s.student_id, s.first_name, s.middle_name, s.last_name,
                s.birthdate, s.email, s.address, s.phone_number, s.cor,
                s.year_level, s.course, s.student_number, s.profile_image,
                s.password, s.consent_given_at, s.consent_version,
                COALESCE(s.must_change_password, 0) AS must_change_password,
                s.created_at,
                CASE
                  WHEN s.expire_date <= CURRENT_TIMESTAMP THEN 'expired'
                  ELSE 'active'
                END AS account_status,
                s.expire_date,
                (s.expire_date <= CURRENT_TIMESTAMP) AS is_expired,
                a.register_status, a.registered_date, a.approved_date,
                COALESCE(x.is_banned, FALSE) AS is_banned
         FROM student s
         LEFT JOIN accregistration a ON s.student_id = a.student_id
         LEFT JOIN account_access x
           ON x.role = 'seller' AND x.account_id = s.student_id
         WHERE s.student_number = ?`,
        [identifier],
      ),
    ]);

    const admin = admins[0] || null;
    const seller = students[0] || null;
    const [adminMatches, sellerMatches] = await Promise.all([
      admin ? bcrypt.compare(password, admin.password) : false,
      seller ? bcrypt.compare(password, seller.password) : false,
    ]);
    const matchingAccounts = [
      ...(adminMatches ? [{ accountType: "admin", user: admin }] : []),
      ...(sellerMatches ? [{ accountType: "seller", user: seller }] : []),
    ];

    if (matchingAccounts.length !== 1) {
      recordLogin({
        action: "LOGIN",
        actor: identifier,
        role:
          matchingAccounts.length > 1
            ? "Unknown"
            : admin
              ? admin.role || "Admin"
              : seller
                ? "Student"
                : "Unknown",
        status: "FAILED",
        information:
          matchingAccounts.length > 1
            ? "Login identifier matches multiple account types"
            : "Invalid credentials",
      });

      if (matchingAccounts.length > 1) {
        return res.status(409).json({
          message:
            "These credentials match multiple account types. Please contact an administrator.",
        });
      }

      return res.status(401).json({ message: "Invalid credentials" });
    }

    const [{ accountType, user }] = matchingAccounts;

    if (accountType === "admin") {
      if (Number(user.is_banned)) {
        return res.status(403).json({ message: "Admin account is banned." });
      }

      const token = jwt.sign(
        {
          id: user.admin_id,
          admin_id: user.admin_id,
          username: user.username,
          first_name: user.first_name,
          last_name: user.last_name,
          image: user.image,
          email: user.email,
          role: user.role || "admin",
          can_add: user.can_add || 0,
          can_edit: user.can_edit || 0,
          can_delete: user.can_delete || 0,
          can_promote: user.can_promote || 0,
          can_demote: user.can_demote || 0,
          password_changed: user.password_changed,
          created_at: user.created_at,
          updated_at: user.updated_at,
        },
        getJwtSecret(),
        { expiresIn: "3h" },
      );

      res.cookie("admin_token", token, getAuthCookieOptions());
      recordLogin({
        action: "LOGIN",
        actor: user.username,
        role: user.role || "Admin",
        status: "SUCCESS",
        information: "Admin logged in",
      });
      return res.json({
        success: true,
        account_type: "admin",
        token,
        admin_id: user.admin_id,
        username: user.username,
        first_name: user.first_name,
        last_name: user.last_name,
        image: user.image,
        email: user.email,
        role: user.role || "admin",
        can_add: user.can_add || 0,
        can_edit: user.can_edit || 0,
        can_delete: user.can_delete || 0,
        can_promote: user.can_promote || 0,
        can_demote: user.can_demote || 0,
        password_changed: user.password_changed,
        created_at: user.created_at,
        updated_at: user.updated_at,
      });
    }

    if (Number(user.is_banned)) {
      return res.status(403).json({ message: "Seller account is banned." });
    }

    if (user.is_expired) {
      await queryRows(
        "UPDATE student SET account_status = 'expired' WHERE student_id = ?",
        [user.student_id],
      );
      return res.status(403).json({ message: "Student account has expired." });
    }

    const token = jwt.sign(
      {
        id: user.student_id,
        student_id: user.student_id,
        student_number: user.student_number,
        role: "seller",
      },
      getJwtSecret(),
      { expiresIn: "3h", algorithm: "HS256" },
    );

    res.cookie("seller_token", token, getAuthCookieOptions(1));

    const defaultPassword = String(user.last_name || "")
      .trim()
      .toUpperCase();
    const mustChangePassword = Boolean(
      Number(user.must_change_password) ||
        (defaultPassword && password.trim() === defaultPassword),
    );
    const requiresFirstLoginSetup = Boolean(
      !user.consent_given_at || mustChangePassword,
    );

    recordLogin({
      action: "LOGIN",
      actor: user.student_number,
      role: "Student",
      status: "SUCCESS",
      information: "Student logged in",
    });
    return res.json({
      success: true,
      account_type: "seller",
      role: "seller",
      token,
      student_id: user.student_id,
      first_name: user.first_name,
      middle_name: user.middle_name,
      last_name: user.last_name,
      birthdate: user.birthdate,
      email: user.email,
      address: user.address,
      phone_number: user.phone_number,
      profile_image: user.profile_image,
      cor: user.cor,
      year_level: user.year_level,
      student_number: user.student_number,
      course: user.course,
      consent_given_at: user.consent_given_at,
      consent_version: user.consent_version,
      must_change_password: mustChangePassword,
      requires_first_login_setup: requiresFirstLoginSetup,
      register_status: user.register_status,
      registered_date: user.registered_date,
      approved_date: user.approved_date,
      created_at: user.created_at,
      account_status: user.account_status,
      expire_date: user.expire_date,
    });
  } catch (error) {
    console.error("Unified login failed:", error);
    return res.status(500).json({ message: "Unable to log in." });
  }
});

router.post(
  "/forgot-password/send-otp",
  authRateLimiter,
  async (req, res) => {
    const identifier =
      typeof req.body?.identifier === "string"
        ? req.body.identifier.trim()
        : "";
    const email = normalizeEmail(req.body?.email);

    if (!identifier || !isValidEmailAddress(email)) {
      return res.status(400).json({
        message: "Username or student number and a valid email are required.",
      });
    }

    try {
      const accounts = await findManagementAccounts(identifier, email);
      let otpResult = null;

      if (
        accounts.length === 1 &&
        !Number(accounts[0].user.is_banned) &&
        !Number(accounts[0].user.is_expired)
      ) {
        const { accountType, user } = accounts[0];
        otpResult = await createAndSendBuyerOtp({
          email,
          purpose: PASSWORD_RESET_PURPOSE,
          recipientName: user.first_name,
          accountName: accountType === "admin" ? "admin" : "student/seller",
        });
      }

      return res.json({
        message:
          "If those details match an active account, a verification code has been sent to its email.",
        expiresInSeconds: otpResult?.expiresInSeconds || OTP_TTL_SECONDS,
        resendCooldownSeconds:
          otpResult?.resendCooldownSeconds || OTP_RESEND_COOLDOWN_SECONDS,
      });
    } catch (error) {
      console.error("Management account password reset OTP send failed:", error);
      return res.status(error.status || 500).json({
        message: error.message || "Unable to send a verification code.",
        ...(error.retryAfterSeconds
          ? { retryAfterSeconds: error.retryAfterSeconds }
          : {}),
      });
    }
  },
);

router.post(
  "/forgot-password/verify-otp",
  authRateLimiter,
  async (req, res) => {
    const identifier =
      typeof req.body?.identifier === "string"
        ? req.body.identifier.trim()
        : "";
    const email = normalizeEmail(req.body?.email);
    const otp = String(req.body?.otp || "").trim();

    if (!identifier || !isValidEmailAddress(email)) {
      return res.status(400).json({
        message: "Username or student number and a valid email are required.",
      });
    }

    try {
      const accounts = await findManagementAccounts(identifier, email);
      if (
        accounts.length !== 1 ||
        Number(accounts[0].user.is_banned) ||
        Number(accounts[0].user.is_expired)
      ) {
        return res.status(400).json({
          message: "The account details or verification code are invalid.",
        });
      }

      const { otpId } = await verifyBuyerOtp({
        email,
        purpose: PASSWORD_RESET_PURPOSE,
        otp,
        consume: false,
      });
      const { accountType, user } = accounts[0];
      const accountId =
        accountType === "admin" ? user.admin_id : user.student_id;
      const resetToken = jwt.sign(
        {
          purpose: "management_account_password_reset",
          account_type: accountType,
          account_id: accountId,
          email,
          otp_id: otpId,
        },
        getJwtSecret(),
        { expiresIn: "10m", algorithm: "HS256" },
      );

      return res.json({
        message: "Code verified. You can now set a new password.",
        resetToken,
      });
    } catch (error) {
      console.error("Management password reset OTP verification failed:", error);
      return res.status(error.status || 500).json({
        message: error.message || "Unable to verify the code.",
      });
    }
  },
);

router.post("/forgot-password/reset", authRateLimiter, async (req, res) => {
  const resetToken = String(req.body?.resetToken || "").trim();
  const newPassword = String(req.body?.newPassword || "");

  if (!resetToken) {
    return res.status(400).json({
      message: "Password reset session is missing. Please verify your code again.",
    });
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({
      message: "New password must be between 8 and 128 characters.",
    });
  }

  let connection;
  try {
    let payload;
    try {
      payload = jwt.verify(resetToken, getJwtSecret(), {
        algorithms: ["HS256"],
      });
    } catch {
      return res.status(401).json({
        message: "Your reset session has expired. Please request a new code.",
      });
    }
    if (
      payload?.purpose !== "management_account_password_reset" ||
      !["admin", "seller"].includes(payload.account_type) ||
      !payload.account_id ||
      !payload.otp_id ||
      !payload.email
    ) {
      return res.status(401).json({ message: "Invalid password reset session." });
    }

    await ensureBuyerOtpTable();
    connection = await db.promise().getConnection();
    await connection.beginTransaction();

    const [otpRows] = await connection.query(
      `SELECT otp_id, verified_at, used_at
         FROM buyer_email_otps
        WHERE otp_id = ? AND email = ? AND purpose = ?
        LIMIT 1
        FOR UPDATE`,
      [payload.otp_id, normalizeEmail(payload.email), PASSWORD_RESET_PURPOSE],
    );
    if (
      !otpRows.length ||
      !otpRows[0].verified_at ||
      otpRows[0].used_at
    ) {
      await connection.rollback();
      return res.status(401).json({
        message: "This password reset session has expired or was already used.",
      });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    let updateResult;
    if (payload.account_type === "admin") {
      const [accounts] = await connection.query(
        `SELECT admin_id FROM admin
          WHERE admin_id = ? AND LOWER(email) = ?
          LIMIT 1
          FOR UPDATE`,
        [payload.account_id, normalizeEmail(payload.email)],
      );
      if (!accounts.length) {
        await connection.rollback();
        return res.status(401).json({ message: "Invalid password reset session." });
      }
      const [accessRows] = await connection.query(
        `SELECT COALESCE(is_banned, FALSE) AS is_banned
           FROM account_access
          WHERE role = 'admin' AND account_id = ?
          LIMIT 1`,
        [payload.account_id],
      );
      if (accessRows.length && Number(accessRows[0].is_banned)) {
        await connection.rollback();
        return res.status(403).json({ message: "Admin account is banned." });
      }
      [updateResult] = await connection.query(
        `UPDATE admin
            SET password = ?, password_changed = COALESCE(password_changed, 0) + 1
          WHERE admin_id = ?`,
        [passwordHash, payload.account_id],
      );
    } else {
      const [accounts] = await connection.query(
        `SELECT student_id, (expire_date <= CURRENT_TIMESTAMP) AS is_expired
           FROM student
          WHERE student_id = ? AND LOWER(email) = ?
          LIMIT 1
          FOR UPDATE`,
        [payload.account_id, normalizeEmail(payload.email)],
      );
      if (!accounts.length) {
        await connection.rollback();
        return res.status(401).json({ message: "Invalid password reset session." });
      }
      if (Number(accounts[0].is_expired)) {
        await connection.rollback();
        return res.status(403).json({ message: "Student account has expired." });
      }
      const [accessRows] = await connection.query(
        `SELECT COALESCE(is_banned, FALSE) AS is_banned
           FROM account_access
          WHERE role = 'seller' AND account_id = ?
          LIMIT 1`,
        [payload.account_id],
      );
      if (accessRows.length && Number(accessRows[0].is_banned)) {
        await connection.rollback();
        return res.status(403).json({ message: "Seller account is banned." });
      }
      [updateResult] = await connection.query(
        `UPDATE student
            SET password = ?, must_change_password = 0
          WHERE student_id = ?`,
        [passwordHash, payload.account_id],
      );
    }

    if (!updateResult.affectedRows) {
      await connection.rollback();
      return res.status(401).json({ message: "Invalid password reset session." });
    }

    await connection.query(
      `UPDATE buyer_email_otps
          SET used_at = CURRENT_TIMESTAMP
        WHERE otp_id = ?`,
      [payload.otp_id],
    );
    await connection.commit();

    await logAudit({
      action: "FORGOT_PASSWORD_RESET",
      actor: payload.account_id,
      role: payload.account_type === "admin" ? "Admin" : "Student",
      status: "SUCCESS",
      information: "Management account password reset with verified email OTP.",
    }).catch((error) =>
      console.error("Unable to record password reset audit:", error.message),
    );

    return res.json({
      message: "Password updated successfully. You can now sign in.",
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Unable to roll back password reset:", rollbackError);
      }
    }
    console.error("Management account password reset failed:", error);
    return res.status(500).json({
      message: "Unable to reset the password right now.",
    });
  } finally {
    connection?.release();
  }
});

export default router;
