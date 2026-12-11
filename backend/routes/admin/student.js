import express from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import db from "../../database/db.js";
import { authenticateAdmin } from "../../middleware/adminAuthMiddleware.js";
import { requireAdminPermission } from "../../middleware/adminPermissionMiddleware.js";
import { getAccountExpirationDate } from "../../database/systemSettings.js";
import { logAudit } from "../../utils/auditLogger.js";

const router = express.Router();
const MAX_BULK_IMPORT_STUDENTS = 10000;
const MAX_COR_BYTES = 2 * 1024 * 1024;
const SUPPORTED_COR_FORMATS = new Set(["jpeg", "png", "webp"]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[0-9+\-() ]{7,20}$/;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const corUploadDir = path.join(__dirname, "..", "..", "uploads", "seller", "uploadCOR");

const persistCorValue = async (rawCor) => {
  if (rawCor === undefined || rawCor === null) return null;
  const trimmed = String(rawCor).trim();
  if (!trimmed) return null;

  if (/^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(trimmed)) {
    const commaIdx = trimmed.indexOf(",");
    const base64Data = trimmed.slice(commaIdx + 1);
    const buffer = Buffer.from(base64Data, "base64");
    if (!buffer.length || buffer.length > MAX_COR_BYTES) {
      throw Object.assign(new Error("COR image must be 2MB or smaller."), { status: 400 });
    }
    const image = sharp(buffer);
    let metadata;
    try {
      metadata = await image.metadata();
    } catch {
      throw Object.assign(new Error("Please upload a valid JPEG, PNG, or WebP COR image."), { status: 400 });
    }
    if (!SUPPORTED_COR_FORMATS.has(metadata.format)) {
      throw Object.assign(new Error("Please upload a valid JPEG, PNG, or WebP COR image."), { status: 400 });
    }
    const webpBuffer = await image.rotate().webp({ quality: 80, effort: 2 }).toBuffer();
    await fs.mkdir(corUploadDir, { recursive: true });
    const filename = `${Date.now()}-cor-${crypto.randomBytes(4).toString("hex")}.webp`;
    await fs.writeFile(path.join(corUploadDir, filename), webpBuffer);
    return filename;
  }

  if (trimmed.length > 255) {
    throw Object.assign(new Error("Invalid COR image reference."), { status: 400 });
  }
  return trimmed;
};

const MIN_STUDENT_AGE = 17;

const isAtLeastStudentAge = (birthdateString, minAge = MIN_STUDENT_AGE) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birthdateString || "").trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const birthDate = new Date(year, month - 1, day);
  if (
    birthDate.getFullYear() !== year ||
    birthDate.getMonth() !== month - 1 ||
    birthDate.getDate() !== day
  ) {
    return false;
  }
  const today = new Date();
  let age = today.getFullYear() - year;
  const monthDiff = today.getMonth() + 1 - month;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < day)) {
    age -= 1;
  }
  return age >= minAge;
};

const validateStudentContactFields = (payload) => {
  if (payload.email && !EMAIL_PATTERN.test(String(payload.email).trim())) {
    return "Please enter a valid email address.";
  }
  if (payload.phone_number && !PHONE_PATTERN.test(String(payload.phone_number).trim())) {
    return "Please enter a valid phone number (7 to 20 digits/characters).";
  }
  return null;
};

const sanitizeStudentField = (value) => {
  if (value === undefined || value === null) return null;
  const cleaned = String(value)
    .replace(/<[^>]*>/g, "")
    .replace(/^[\s]*[=+\-@\t\r]+/, "")
    .trim();
  return cleaned || null;
};

const sanitizeStudentPayload = (raw = {}) => {
  const sanitized = { ...raw };
  const textFields = [
    "first_name",
    "middle_name",
    "last_name",
    "birthdate",
    "email",
    "address",
    "phone_number",
    "year_level",
    "course",
    "student_number",
  ];
  for (const field of textFields) {
    if (Object.prototype.hasOwnProperty.call(raw, field)) {
      sanitized[field] = sanitizeStudentField(raw[field]);
    }
  }
  return sanitized;
};

// 🟢 Get all students, optionally filter by status
router.get("/", authenticateAdmin, (req, res) => {
  const { status } = req.query;
  let sql = `
    SELECT 
      s.student_id,
      s.first_name, 
      s.middle_name, 
      s.last_name, 
      s.birthdate, 
      s.email, 
      s.address, 
      s.phone_number, 
      s.profile_image,
      s.cor, 
      s.year_level, 
      s.course, 
      s.student_number, 
      s.created_at,
      CASE
        WHEN s.expire_date <= CURRENT_TIMESTAMP
        THEN 'expired'
        ELSE 'active'
      END AS account_status,
      s.expire_date,
      a.register_status, 
      a.registered_date,
      a.approved_date, 
      a.admin_id,
      COALESCE(x.strikes, 0) AS strikes,
      COALESCE(x.is_banned, FALSE) AS is_banned
    FROM student s
    LEFT JOIN accregistration a ON s.student_id = a.student_id
    LEFT JOIN account_access x ON x.role = 'seller' AND x.account_id = s.student_id
  `;
  const params = [];

  if (status) {
    const normalizedStatus = String(status).trim().toLowerCase();
    if (normalizedStatus === "verified") {
      sql += ` WHERE (a.register_status IS NULL OR LOWER(TRIM(a.register_status)) = 'verified')`;
    } else {
      sql += ` WHERE LOWER(TRIM(a.register_status)) = ?`;
      params.push(normalizedStatus);
    }
  }

  sql += ` ORDER BY s.student_id ASC`;

  db.query(sql, params, (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

// 🔍 Get single student by ID
router.get("/:id", authenticateAdmin, (req, res) => {
  const { id } = req.params;
  const sql = `
    SELECT 
      s.student_id,
      s.first_name, 
      s.middle_name, 
      s.last_name, 
      s.birthdate, 
      s.email, 
      s.address, 
      s.phone_number, 
      s.profile_image,
      s.cor, 
      s.year_level, 
      s.course, 
      s.student_number, 
      s.created_at,
      CASE
        WHEN s.expire_date <= CURRENT_TIMESTAMP
        THEN 'expired'
        ELSE 'active'
      END AS account_status,
      s.expire_date,
      a.register_status, 
      a.registered_date,
      a.approved_date, 
      a.admin_id 
    FROM student s 
    LEFT JOIN accregistration a ON s.student_id = a.student_id 
    WHERE s.student_id = ?
  `;

  db.query(sql, [id], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    if (results.length === 0)
      return res.status(404).json({ error: "Student not found" });
    res.json(results[0]);
  });
});

// ➕ Bulk Add Students from Excel/CSV
router.post(
  "/bulk",
  authenticateAdmin,
  requireAdminPermission("can_add"),
  (req, res) => {
    const rawStudents = Array.isArray(req.body?.students) ? req.body.students : [];

    if (rawStudents.length === 0) {
      return res.status(400).json({ message: "No students provided" });
    }

    if (rawStudents.length > MAX_BULK_IMPORT_STUDENTS) {
      return res.status(400).json({
        message: `Bulk import cannot exceed ${MAX_BULK_IMPORT_STUDENTS} student rows per request.`,
      });
    }

    const students = rawStudents.map((row) => sanitizeStudentPayload(row));
    const adminId = req.user?.admin_id || null;
    const adminActor = req.user?.username || adminId || "Admin";
    let createdCount = 0;
    let reactivatedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    const processStudent = (index, expirationDate) => {
      if (index >= students.length) {
        const summary = `Bulk import complete: ${createdCount} added, ${updatedCount} updated, ${reactivatedCount} reactivated, ${skippedCount} unchanged/skipped`;
        logAudit({
          action: "BULK_IMPORT_STUDENTS",
          actor: adminActor,
          role: "Admin",
          status: "SUCCESS",
          information: summary,
        }).catch(() => {});
        return res.status(201).json({
          message: summary,
          added: createdCount,
          updated: updatedCount,
          reactivated: reactivatedCount,
          skipped: skippedCount,
        });
      }

      const studentData = students[index];
      const studentNumber = studentData.student_number;

      const createStudent = () => {
        createStudentRecord(studentData, adminId, expirationDate, (err) => {
          if (err) {
            return res.status(err.status || 500).json({ message: err.message });
          }

          createdCount += 1;
          processStudent(index + 1, expirationDate);
        });
      };

      if (!studentNumber) {
        return createStudent();
      }

      db.query(
        `SELECT student_id, DATE_FORMAT(birthdate, '%Y-%m-%d') AS birthdate,
                email, address, phone_number, course, year_level,
                (expire_date <= CURRENT_TIMESTAMP) AS is_expired
         FROM student WHERE student_number = ? LIMIT 1`,
        [studentNumber],
        (lookupError, results) => {
          if (lookupError) {
            return res.status(500).json({ message: lookupError.message });
          }

          if (results.length === 0) {
            return createStudent();
          }

          const existingStudent = results[0];
          const updatableFields = [
            "birthdate",
            "email",
            "address",
            "phone_number",
            "course",
            "year_level",
          ];
          const changedFields = updatableFields.flatMap((field) => {
            if (
              !Object.prototype.hasOwnProperty.call(studentData, field)
              || studentData[field] == null
            ) {
              return [];
            }
            const value = String(studentData[field]).trim();
            if (!value || value === String(existingStudent[field] ?? "").trim()) {
              return [];
            }
            return [{ field, value }];
          });

          if (!existingStudent.is_expired) {
            if (!changedFields.length) {
              skippedCount += 1;
              return processStudent(index + 1, expirationDate);
            }

            const assignments = changedFields.map(({ field }) => `${field} = ?`);
            const values = changedFields.map(({ value }) => value);
            db.query(
              `UPDATE student SET ${assignments.join(", ")} WHERE student_id = ?`,
              [...values, existingStudent.student_id],
              (updateError, updateResult) => {
                if (updateError) {
                  return res.status(500).json({ message: updateError.message });
                }
                if (updateResult.affectedRows > 0) {
                  updatedCount += 1;
                } else {
                  skippedCount += 1;
                }
                processStudent(index + 1, expirationDate);
              },
            );
            return;
          }

          const assignments = changedFields.map(({ field }) => `${field} = ?`);
          const values = changedFields.map(({ value }) => value);
          assignments.push(
            "account_status = 'active'",
            "expire_date = DATE_ADD(?, INTERVAL 1 DAY)",
          );
          values.push(
            expirationDate,
            existingStudent.student_id,
          );
          db.query(
            `UPDATE student SET ${assignments.join(", ")}
             WHERE student_id = ? AND expire_date <= CURRENT_TIMESTAMP`,
            values,
            (reactivationError, updateResult) => {
              if (reactivationError) {
                return res.status(500).json({ message: reactivationError.message });
              }

              if (updateResult.affectedRows > 0) {
                reactivatedCount += 1;
              } else {
                skippedCount += 1;
              }
              processStudent(index + 1, expirationDate);
            },
          );
        },
      );
    };

    getAccountExpirationDate((settingsError, expirationDate) => {
      if (settingsError) {
        console.error("Unable to load student expiration date:", settingsError);
        return res.status(500).json({ message: "Unable to load account expiration date." });
      }
      processStudent(0, expirationDate);
    });
  },
);

router.post(
  "/:id/reactivate",
  authenticateAdmin,
  requireAdminPermission("can_edit"),
  (req, res) => {
    getAccountExpirationDate((settingsError, expirationDate) => {
      if (settingsError) {
        console.error("Unable to load student expiration date:", settingsError);
        return res.status(500).json({ message: "Unable to load account expiration date." });
      }

      db.query(
        `UPDATE student
         SET account_status = 'active',
             expire_date = DATE_ADD(?, INTERVAL 1 DAY)
         WHERE student_id = ? AND expire_date <= CURRENT_TIMESTAMP`,
        [expirationDate, req.params.id],
        (err, result) => {
          if (err) return res.status(500).json({ message: err.message });
          if (result.affectedRows === 0) {
            return res.status(409).json({
              message: "Student account is already active or does not exist.",
            });
          }
          logAudit({
            action: "REACTIVATE_STUDENT",
            actor: req.user?.username || req.user?.admin_id || "Admin",
            role: "Admin",
            status: "SUCCESS",
            information: `Reactivated student ID ${req.params.id} through ${expirationDate}`,
          }).catch(() => {});
          return res.json({
            message: `Student account reactivated through ${expirationDate}.`,
          });
        },
      );
    });
  },
);

// ✏️ Update student profile and registration status
router.put(
  "/:id",
  authenticateAdmin,
  requireAdminPermission("can_edit"),
  async (req, res) => {
    const { id } = req.params;
    const sanitizedBody = sanitizeStudentPayload(req.body || {});
    const validationError = validateStudentContactFields(sanitizedBody);
    if (validationError) {
      return res.status(400).json({ error: validationError, message: validationError });
    }

    if (Object.prototype.hasOwnProperty.call(req.body || {}, "cor")) {
      try {
        sanitizedBody.cor = await persistCorValue(req.body.cor);
      } catch (corError) {
        return res.status(corError.status || 400).json({
          error: corError.message,
          message: corError.message,
        });
      }
    }

    const profileFields = [
      "first_name",
      "middle_name",
      "last_name",
      "birthdate",
      "email",
      "address",
      "phone_number",
      "year_level",
      "course",
      "student_number",
      "cor",
    ];
    const profileUpdates = profileFields.filter((field) =>
      Object.prototype.hasOwnProperty.call(sanitizedBody, field),
    );
    const { register_status } = sanitizedBody;

    if (profileUpdates.length === 0 && !register_status) {
      return res
        .status(400)
        .json({ error: "At least one student field is required" });
    }

    const updateStatus = () => {
      logAudit({
        action: "UPDATE_STUDENT",
        actor: req.user?.username || req.user?.admin_id || "Admin",
        role: "Admin",
        status: "SUCCESS",
        information: `Updated student ID ${id}${register_status ? ` (status: ${register_status})` : ""}`,
      }).catch(() => {});
      if (!register_status)
        return res.json({ message: "Student updated successfully" });

      const statusLower = String(register_status).toLowerCase();

      if (statusLower === "verified") {
        const adminId = req.user?.admin_id || null;
        const approvedDate = new Date()
          .toISOString()
          .slice(0, 19)
          .replace("T", " ");

        const updateSql = `
      UPDATE accregistration
      SET register_status = 'verified', approved_date = ?, admin_id = ?
      WHERE student_id = ?
    `;

        db.query(updateSql, [approvedDate, adminId, id], (err, result) => {
          if (err) return res.status(500).json({ error: err.message });

          if (result.affectedRows === 0) {
            // No accregistration row exists yet — insert one
            const insertSql = `
          INSERT INTO accregistration (student_id, register_status, approved_date, admin_id)
          VALUES (?, 'verified', ?, ?)
        `;
            db.query(insertSql, [id, approvedDate, adminId], (insErr) => {
              if (insErr)
                return res.status(500).json({ error: insErr.message });
              return res.json({ message: "Student verified successfully" });
            });
            return;
          }

          return res.json({ message: "Student verified successfully" });
        });
        return;
      }

      // For other statuses, update or insert into accregistration
      const updateSql = `UPDATE accregistration SET register_status = ? WHERE student_id = ?`;
      db.query(updateSql, [register_status, id], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });

        if (result.affectedRows === 0) {
          const insertSql = `INSERT INTO accregistration (student_id, register_status) VALUES (?, ?)`;
          db.query(insertSql, [id, register_status], (insErr) => {
            if (insErr) return res.status(500).json({ error: insErr.message });
            return res.json({ message: "Student status updated" });
          });
          return;
        }

        return res.json({ message: "Student status updated" });
      });
    };

    if (profileUpdates.length === 0) return updateStatus();

    const profileSql = `UPDATE student SET ${profileUpdates.map((field) => `${field} = ?`).join(", ")} WHERE student_id = ?`;
    db.query(
      profileSql,
      [
        ...profileUpdates.map((field) =>
          field === "middle_name" ? sanitizedBody[field] || "" : sanitizedBody[field] || null,
        ),
        id,
      ],
      (err, result) => {
        if (err) {
          if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
              error: "Email or student number already exists",
              message: "Email or student number already exists",
            });
          }
          return res.status(500).json({ error: err.message });
        }
        updateStatus();
      },
    );
  },
);
const formatDateTime = () =>
  new Date().toISOString().slice(0, 19).replace("T", " ");

const createStudentRecord = (studentData, adminId, expirationDate, callback) => {
  const requiredFields = [
    "first_name",
    "last_name",
    "student_number",
  ];

  const missingField = requiredFields.find(
    (field) =>
      studentData[field] === undefined ||
      studentData[field] === null ||
      !String(studentData[field]).trim(),
  );

  if (missingField) {
    return callback(
      {
        status: 400,
        message: `Missing required student field: ${missingField}`,
      },
      null,
    );
  }

  const now = formatDateTime();
  const password = String(studentData.last_name).trim().toUpperCase();
  bcrypt.hash(password, 10, (hashErr, passwordHash) => {
    if (hashErr) {
      return callback({ status: 500, message: "Unable to secure student password." }, null);
    }

  const studentSql = `
    INSERT INTO student (
      first_name,
      middle_name,
      last_name,
      birthdate,
      email,
      address,
      phone_number,
      cor,
      year_level,
      course,
      student_number,
      profile_image,
      password,
      consent_given_at,
      consent_version,
      must_change_password,
      created_at,
      account_status,
      expire_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'profile.jpg', ?, NULL, NULL, 1, CURRENT_TIMESTAMP, 'active', DATE_ADD(?, INTERVAL 1 DAY))
  `;

  db.query(
    studentSql,
    [
      studentData.first_name,
      studentData.middle_name || "",
      studentData.last_name,
      studentData.birthdate || null,
      studentData.email || null,
      studentData.address || null,
      studentData.phone_number || null,
      studentData.cor || null,
      studentData.year_level || null,
      studentData.course || null,
      studentData.student_number,
      passwordHash,
      expirationDate,
    ],
    (err, result) => {
      if (err) {
        if (err.code === "ER_DUP_ENTRY") {
          return callback(
            {
              status: 409,
              message: "Email or student number already exists",
            },
            null,
          );
        }

        return callback(
          {
            status: 500,
            message: err.message,
          },
          null,
        );
      }

      const studentId = result.insertId;
      const registrationSql = `
        INSERT INTO accregistration (
          student_id,
          registered_date,
          register_status,
          approved_date,
          admin_id
        ) VALUES (?, ?, 'verified', ?, ?)
      `;

      db.query(
        registrationSql,
        [studentId, now, now, adminId || null],
        (registrationErr) => {
          if (registrationErr) {
            return callback(
              {
                status: 500,
                message: registrationErr.message,
              },
              null,
            );
          }

          return callback(null, {
            student_id: studentId,
            first_name: studentData.first_name,
            middle_name: studentData.middle_name || "",
            last_name: studentData.last_name,
            birthdate: studentData.birthdate || null,
            email: studentData.email || null,
            address: studentData.address || null,
            phone_number: studentData.phone_number || null,
            cor: studentData.cor || null,
            year_level: studentData.year_level || null,
            course: studentData.course || null,
            student_number: studentData.student_number,
            profile_image: "profile.jpg",
            account_status: "active",
            register_status: "verified",
            registered_date: now,
            approved_date: now,
            admin_id: adminId || null,
            strikes: 0,
            is_banned: 0,
          });
        },
      );
    },
  );
  });
};

router.post(
  "/",
  authenticateAdmin,
  requireAdminPermission("can_add"),
  async (req, res) => {
    const studentData = sanitizeStudentPayload(req.body || {});
    const validationError = validateStudentContactFields(studentData);
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }
    if (!isAtLeastStudentAge(studentData.birthdate, MIN_STUDENT_AGE)) {
      return res
        .status(400)
        .json({ message: `Student must be at least ${MIN_STUDENT_AGE} years old.` });
    }

    if (Object.prototype.hasOwnProperty.call(req.body || {}, "cor")) {
      try {
        studentData.cor = await persistCorValue(req.body.cor);
      } catch (corError) {
        return res.status(corError.status || 400).json({ message: corError.message });
      }
    }

    getAccountExpirationDate((settingsError, expirationDate) => {
      if (settingsError) {
        console.error("Unable to load student expiration date:", settingsError);
        return res.status(500).json({ message: "Unable to load account expiration date." });
      }

      createStudentRecord(studentData, req.user?.admin_id, expirationDate, (err, result) => {
        if (err) {
          return res.status(err.status || 500).json({ message: err.message });
        }

        logAudit({
          action: "CREATE_STUDENT",
          actor: req.user?.username || req.user?.admin_id || "Admin",
          role: "Admin",
          status: "SUCCESS",
          information: `Created student record ${studentData.student_number || result?.student_id}`,
        }).catch(() => {});

        return res.status(201).json({
          message: "Student added successfully",
          student: result,
        });
      });
    });
  },
);

router.delete(
  "/:id",
  authenticateAdmin,
  requireAdminPermission("can_delete"),
  (req, res) => {
    db.query(
      "DELETE FROM student WHERE student_id = ?",
      [req.params.id],
      (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        if (result.affectedRows === 0)
          return res.status(404).json({ error: "Student not found" });
        logAudit({
          action: "DELETE_STUDENT",
          actor: req.user?.username || req.user?.admin_id || "Admin",
          role: "Admin",
          status: "SUCCESS",
          information: `Deleted student ID ${req.params.id}`,
        }).catch(() => {});
        res.json({ message: "Student deleted successfully" });
      },
    );
  },
);
export default router;
