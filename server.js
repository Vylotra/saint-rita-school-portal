const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
require("dotenv").config();
"use strict";

const nodemailer = require("nodemailer");

const emailTransporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD
  }
});
async function sendParentEmail(parentEmail, subject, message) {
  if (!parentEmail) {
    console.log("Parent email not found.");
    return false;
  }

  try {
    await emailTransporter.sendMail({
      from: `"Saint Rita's High School" <${process.env.GMAIL_USER}>`,
      to: parentEmail,
      subject: subject,
      text: message
    });

    console.log(`Email sent successfully to ${parentEmail}`);
    return true;
  } catch (error) {
    console.error("Email sending failed:", error.message);
    return false;
  }
}

async function sendMonthlyAttendanceReports(year, month) {
  const monthStart =
    `${year}-${String(month).padStart(2, "0")}-01`;

  const nextMonth = new Date(Date.UTC(year, month, 1));
  const monthEnd = nextMonth.toISOString().slice(0, 10);

  const monthName = new Date(
    Date.UTC(year, month - 1, 1)
  ).toLocaleString("en-US", {
    month: "long",
    timeZone: "UTC"
  });

  const students = db.prepare(`
    SELECT id, full_name, parent_email,
           student_class, roll_number
    FROM users
    WHERE role = 'student'
      AND parent_email IS NOT NULL
      AND parent_email != ''
      AND EXISTS (
        SELECT 1
        FROM attendance
        WHERE attendance.student_id = users.id
          AND attendance.attendance_date >= ?
          AND attendance.attendance_date < ?
      )
  `).all(monthStart, monthEnd);

  let sentCount = 0;
  let failedCount = 0;

  const getSummary = db.prepare(`
    SELECT
      COUNT(DISTINCT attendance_date) AS total_days,
      SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present_days,
      SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent_days,
      SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) AS late_days
    FROM attendance
    WHERE student_id = ?
      AND attendance_date >= ?
      AND attendance_date < ?
  `);

  for (const student of students) {
    const summary = getSummary.get(
      student.id,
      monthStart,
      monthEnd
    );

    const total = summary.total_days || 0;
    const present = summary.present_days || 0;
    const absent = summary.absent_days || 0;
    const late = summary.late_days || 0;

    const percentage = total > 0
      ? ((present + late) / total * 100).toFixed(2)
      : "0.00";

    const message = `
Dear Parent / Guardian,

Monthly Attendance Report - Saint Rita's High School

Student Name: ${student.full_name}
Class: ${student.student_class || "Not provided"}
Roll Number: ${student.roll_number || "Not provided"}

Month: ${monthName} ${year}

Total School Days: ${total}
Present Days: ${present}
Absent Days: ${absent}
Late Days: ${late}

Attendance Percentage: ${percentage}%

Regards,
Saint Rita's High School
    `.trim();

    const success = await sendParentEmail(
      student.parent_email,
      `Monthly Attendance Report - ${monthName} ${year}`,
      message
    );

    if (success) {
      sentCount++;
    } else {
      failedCount++;
    }
  }

  console.log(
    `Monthly reports completed. Sent: ${sentCount}, Failed: ${failedCount}`
  );

  return { sentCount, failedCount };
}

const crypto = require("crypto");
const express = require("express");
const cron = require("node-cron");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const noticeStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, "uploads"));
  },
  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const uniqueName =
      `notice-${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`;

    cb(null, uniqueName);
  }
});

const routineStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, "uploads"));
  },
  filename: (req, file, cb) => {
    const uniqueName =
      "routine-" + Date.now() +
      path.extname(file.originalname).toLowerCase();

    cb(null, uniqueName);
  }
});

const noticeUpload = multer({
  storage: noticeStorage,
  limits: {
    fileSize: 5 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const allowedExtensions = [".jpg", ".jpeg", ".png"];
    const allowedMimeTypes = ["image/jpeg", "image/png"];

    if (
      allowedExtensions.includes(extension) &&
      allowedMimeTypes.includes(file.mimetype)
    ) {
      return cb(null, true);
    }

    cb(new Error("শুধু JPG, JPEG অথবা PNG ছবি Upload করা যাবে।"));
  }
});

const routineUpload = multer({
  storage: routineStorage,
  limits: {
    fileSize: 5 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();

    const allowedExtensions = [".jpg", ".jpeg", ".png"];
    const allowedMimeTypes = ["image/jpeg", "image/png"];

    if (
      allowedExtensions.includes(extension) &&
      allowedMimeTypes.includes(file.mimetype)
    ) {
      return cb(null, true);
    }

    cb(new Error("শুধু JPG, JPEG অথবা PNG ছবি Upload করা যাবে।"));
  }
});

const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");

const app = express();
app.get("/api/test-email", requireLogin, requireRole("admin"), async (req, res) => {
  try {
    await emailTransporter.verify();

    res.json({
      success: true,
      message: "Gmail connection successful!"
    });
  } catch (error) {
    console.error("Gmail connection error:", error.message);

    res.status(500).json({
      success: false,
      message: "Gmail connection failed."
    });
  }
});
const PORT = Number(process.env.PORT) || 3000;
const db = new Database(path.join(__dirname, "school-portal.db"));


const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    message: "Too many login attempts. Please try again after 15 minutes."
  }
});

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// PASSWORD RESET DATABASE TABLE
db.exec(`
  CREATE TABLE IF NOT EXISTS password_resets (
    user_id INTEGER PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);


// NOTICE BOARD DATABASE TABLE
db.exec(`
  CREATE TABLE IF NOT EXISTS notices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    image_filename TEXT,
    created_by INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT,
    FOREIGN KEY (created_by) REFERENCES users(id)
  );
`);
// Add image_filename column to existing notices table
const noticeColumns = db.prepare(
  "PRAGMA table_info(notices)"
).all();

if (!noticeColumns.some(column => column.name === "image_filename")) {
  db.exec("ALTER TABLE notices ADD COLUMN image_filename TEXT");
}
// ==================================================
// DATABASE TABLES
// ==================================================

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('student','teacher','admin')),
    student_class TEXT,
    section TEXT,
    roll_number TEXT,
    mentor TEXT,
    subject TEXT,
    join_code TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

CREATE TABLE IF NOT EXISTS student_mentor_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL UNIQUE,
    teacher_id INTEGER NOT NULL,
    linked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(teacher_id) REFERENCES users(id) ON DELETE CASCADE,
    CHECK(student_id != teacher_id)
  );

CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    teacher_id INTEGER NOT NULL,
    attendance_date TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('Present','Absent','Late')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(teacher_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(student_id, attendance_date)
  );




CREATE TABLE IF NOT EXISTS results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    exam_name TEXT NOT NULL,
    subject TEXT NOT NULL,
    marks_obtained REAL NOT NULL CHECK(marks_obtained >= 0),
    total_marks REAL NOT NULL CHECK(total_marks > 0),
    grade TEXT NOT NULL,
    remarks TEXT,
    entered_by INTEGER,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(entered_by) REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE(student_id, exam_name, subject)
  );

CREATE TABLE IF NOT EXISTS class_routine (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    class_name TEXT NOT NULL,
    section TEXT NOT NULL,
    day_of_week TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    subject TEXT NOT NULL,
    room TEXT,
    teacher_id INTEGER,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(teacher_id) REFERENCES users(id) ON DELETE SET NULL
  );

CREATE TABLE IF NOT EXISTS routine_images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    class_name TEXT NOT NULL,
    section TEXT NOT NULL,
    image_filename TEXT NOT NULL,
    uploaded_by INTEGER,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(class_name, section),
    FOREIGN KEY(uploaded_by) REFERENCES users(id) ON DELETE SET NULL
  );

CREATE TABLE IF NOT EXISTS assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    teacher_id INTEGER NOT NULL,
    class_name TEXT NOT NULL,
    section TEXT NOT NULL,
    subject TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    due_date TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(teacher_id) REFERENCES users(id) ON DELETE CASCADE
  );
CREATE TABLE IF NOT EXISTS exams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_name TEXT NOT NULL,
  exam_type TEXT NOT NULL
    CHECK(exam_type IN (
      'C.T',
      'S.T',
      'Half Yearly Examination',
      'Annual Examination'
    )),
  total_marks REAL NOT NULL CHECK(total_marks > 0),
  subject TEXT NOT NULL,
  class_name TEXT NOT NULL,
  section TEXT NOT NULL,
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS exam_marks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_id INTEGER NOT NULL,
  student_id INTEGER NOT NULL,
  marks_obtained REAL NOT NULL
    CHECK(marks_obtained >= 0),
  entered_by INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY(exam_id)
    REFERENCES exams(id) ON DELETE CASCADE,

  FOREIGN KEY(student_id)
    REFERENCES users(id) ON DELETE CASCADE,

  FOREIGN KEY(entered_by)
    REFERENCES users(id) ON DELETE SET NULL,

  UNIQUE(exam_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_exam_marks_student
  ON exam_marks(student_id);

CREATE INDEX IF NOT EXISTS idx_exam_marks_exam
  ON exam_marks(exam_id);


CREATE INDEX IF NOT EXISTS idx_exams_class_section
  ON exams(class_name, section);

CREATE INDEX IF NOT EXISTS idx_exams_teacher
  ON exams(created_by);

CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    teacher_id INTEGER,
    question TEXT NOT NULL,
    answer TEXT,
    status TEXT NOT NULL DEFAULT 'Pending'
      CHECK(status IN ('Pending','Answered')),
    answered_by INTEGER,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    answered_at TEXT,
    FOREIGN KEY(student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(teacher_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY(answered_by) REFERENCES users(id) ON DELETE SET NULL
  );

CREATE INDEX IF NOT EXISTS idx_questions_student
    ON questions(student_id);

CREATE INDEX IF NOT EXISTS idx_questions_teacher
    ON questions(teacher_id);

CREATE INDEX IF NOT EXISTS idx_attendance_student_date
    ON attendance(student_id, attendance_date);

CREATE INDEX IF NOT EXISTS idx_attendance_teacher_date
    ON attendance(teacher_id, attendance_date);

CREATE INDEX IF NOT EXISTS idx_results_student_exam
    ON results(student_id, exam_name);
      CREATE TABLE IF NOT EXISTS auth_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TEXT NOT NULL,

    FOREIGN KEY(user_id)
      REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_auth_tokens_user
    ON auth_tokens(user_id);

  CREATE INDEX IF NOT EXISTS idx_auth_tokens_expiry
    ON auth_tokens(expires_at);

CREATE INDEX IF NOT EXISTS idx_links_teacher
    ON student_mentor_links(teacher_id);

CREATE INDEX IF NOT EXISTS idx_notices_created
    ON school_notices(created_at);

CREATE INDEX IF NOT EXISTS idx_routine_class
    ON class_routine(class_name, section, day_of_week);

CREATE INDEX IF NOT EXISTS idx_assignments_class
    ON assignments(class_name, section);
`);


const attendanceColumns = db.prepare(`
  PRAGMA table_info(attendance)
`).all().map(column => column.name);

if (!attendanceColumns.includes("student_class")) {
  db.exec(`
    ALTER TABLE attendance
    ADD COLUMN student_class TEXT
  `);
}

if (!attendanceColumns.includes("section")) {
  db.exec(`
    ALTER TABLE attendance
    ADD COLUMN section TEXT
  `);
}

const resultsColumns = db.prepare(
  "PRAGMA table_info(results)"
).all();

if (!resultsColumns.some(column => column.name === "exam_id")) {
  db.exec(`
    ALTER TABLE results
    ADD COLUMN exam_id INTEGER REFERENCES exams(id) ON DELETE SET NULL
  `);
}

db.exec(`
  CREATE INDEX IF NOT EXISTS idx_results_exam
  ON results(exam_id)
`);
const schoolNoticeColumns = db.prepare(
  "PRAGMA table_info(school_notices)"
).all();

if (!schoolNoticeColumns.some(column => column.name === "image_filename")) {
  db.exec(
    "ALTER TABLE school_notices ADD COLUMN image_filename TEXT"
  );
}

// Safe migration for older databases.
const userColumns = db.prepare("PRAGMA table_info(users)").all();

if (!userColumns.some(column => column.name === "join_code")) {
  db.exec("ALTER TABLE users ADD COLUMN join_code TEXT");
}
// Add graduation status for student promotion.
if (!userColumns.some(column => column.name === "graduation_status")) {
  db.exec(`
    ALTER TABLE users
    ADD COLUMN graduation_status TEXT NOT NULL DEFAULT 'Active'
  `);
}
// Safe migration for parent email.
const updatedUserColumns = db.prepare(
  "PRAGMA table_info(users)"
).all();

if (!updatedUserColumns.some(column => column.name === "parent_email")) {
  db.exec("ALTER TABLE users ADD COLUMN parent_email TEXT");
}

db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_join_code
  ON users(join_code)
  WHERE join_code IS NOT NULL;
`);

// ==================================================
// ENVIRONMENT
// ==================================================

if (!process.env.SESSION_SECRET) {
  console.error("Missing SESSION_SECRET in .env file.");
  process.exit(1);
}

if (!process.env.ADMIN_REGISTRATION_CODE) {
  console.error("Missing ADMIN_REGISTRATION_CODE in .env file.");
  process.exit(1);
}

// ==================================================
// HELPERS
// ==================================================

function cleanText(value, maxLength = 120) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function generateTeacherJoinCode() {
  return "SR-" + crypto.randomBytes(5).toString("hex").toUpperCase();
}

function createUniqueTeacherJoinCode() {
  const findCode = db.prepare(
    "SELECT id FROM users WHERE join_code = ?"
  );

  for (let i = 0; i < 20; i++) {
    const code = generateTeacherJoinCode();
    if (!findCode.get(code)) return code;
  }

  throw new Error("Could not generate a unique Teacher Join Code.");
}

function publicUser(user) {
  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    role: user.role,
    studentClass: user.student_class,
    graduationStatus: user.graduation_status,
    section: user.section,
    rollNumber: user.roll_number,
    mentor: user.mentor,
    parentEmail: user.parent_email,
    subject: user.subject,
    joinCode: user.role === "teacher" ? user.join_code : null
  };
}
function getUserById(id) {
  return db.prepare(`
   SELECT id, full_name, email, role, student_class, section, roll_number, mentor, parent_email, subject, join_code, graduation_status
FROM users
WHERE id = ?
  `).get(id);
}
function createAuthToken(userId) {
  const token = crypto.randomBytes(32).toString("hex");

  const tokenHash = crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");

  const expiresAt = new Date(
    Date.now() + 1000 * 60 * 60 * 8
  ).toISOString();

  db.prepare(`
    INSERT INTO auth_tokens (
      user_id,
      token_hash,
      expires_at
    )
    VALUES (?, ?, ?)
  `).run(userId, tokenHash, expiresAt);

  return token;
}
function createPasswordResetToken(userId) {
  // Generate a secure random token
  const token = crypto.randomBytes(32).toString("hex");

  // Hash the token before saving it
  const tokenHash = crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");

  // Token expires after 15 minutes
  const expiresAt = Date.now() + 15 * 60 * 1000;

  // Save or replace the user's previous reset token
  db.prepare(`
    INSERT INTO password_resets (
      user_id,
      token_hash,
      expires_at
    )
    VALUES (?, ?, ?)
    ON CONFLICT(user_id)
    DO UPDATE SET
      token_hash = excluded.token_hash,
      expires_at = excluded.expires_at,
      created_at = CURRENT_TIMESTAMP
  `).run(userId, tokenHash, expiresAt);

  // Return the original token for the email link
  return token;
}
function getUserFromAuthToken(token) {
  if (
    typeof token !== "string" ||
    !/^[a-f0-9]{64}$/i.test(token)
  ) {
    return null;
  }

  const tokenHash = crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");

  const sessionToken = db.prepare(`
    SELECT user_id
    FROM auth_tokens
    WHERE token_hash = ?
      AND expires_at > ?
  `).get(tokenHash, new Date().toISOString());

  if (!sessionToken) {
    return null;
  }

  return getUserById(sessionToken.user_id);
}
function requireLogin(req, res, next) {
  const authHeader = req.headers.authorization || "";

  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!token) {
    return res.status(401).json({
      message: "Please log in first."
    });
  }

  const user = getUserFromAuthToken(token);

  if (!user) {
    return res.status(401).json({
      message: "Your login has expired. Please log in again."
    });
  }

  req.user = user;
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        message: `This feature is only available to ${roles.join(" or ")} accounts.`
      });
    }

    next();
  };
}


function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function isValidTime(value) {
  return typeof value === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function calculateGrade(percentage) {
  if (percentage >= 80) return "A+";
  if (percentage >= 70) return "A";
  if (percentage >= 60) return "A-";
  if (percentage >= 50) return "B";
  if (percentage >= 40) return "C";
  if (percentage >= 33) return "D";
  return "F";
}

function handleError(res, error, label) {
  console.error(`${label}:`, error);
  return res.status(500).json({ message: `${label}. Please try again.` });
}

const routineOrder = `
  CASE r.day_of_week
    WHEN 'Monday' THEN 1
    WHEN 'Tuesday' THEN 2
    WHEN 'Wednesday' THEN 3
    WHEN 'Thursday' THEN 4
    WHEN 'Friday' THEN 5
    WHEN 'Saturday' THEN 6
    WHEN 'Sunday' THEN 7
    ELSE 8
  END
`;

// ==================================================
// CREAT JOIN CODES FOR EXISTING TEACHERS
// ==================================================

const teachersWithoutCode = db.prepare(`
  SELECT id FROM users
  WHERE role = 'teacher' AND join_code IS NULL
`).all();

const updateTeacherCode = db.prepare(
  "UPDATE users SET join_code = ? WHERE id = ?"
);

db.transaction(teachers => {
  for (const teacher of teachers) {
    updateTeacherCode.run(createUniqueTeacherJoinCode(), teacher.id);
  }
})(teachersWithoutCode);

// ==================================================
// MIDDLEWARE
// ==================================================

app.disable("x-powered-by");
app.disable("x-powered-by");

app.use(helmet());

app.use(express.json({ limit: "30kb" }));
app.use(express.urlencoded({ extended: false, limit: "30kb" }));
app.use(express.json({ limit: "30kb" }));
app.use(express.urlencoded({ extended: false, limit: "30kb" }));


app.use(express.static(path.join(__dirname, "public")));

app.get("/api/routine-images/:filename", requireLogin, (req, res) => {
  const filename = req.params.filename;

  // Allow only generated routine image filenames
  if (!/^routine-\d+\.(jpg|jpeg|png)$/i.test(filename)) {
    return res.status(400).json({
      message: "Invalid routine image filename."
    });
  }

  const imagePath = path.join(__dirname, "uploads", filename);

  res.sendFile(imagePath, (error) => {
    if (error && !res.headersSent) {
      res.status(error.statusCode === 404 ? 404 : 500).json({
        message: "Routine image could not be loaded."
      });
    }
  });
});


app.get("/api/notice-images/:filename", requireLogin, (req, res) => {
  const filename = req.params.filename;

  // Allow only generated notice image filenames
  if (!/^notice-\d+-\d+\.(jpg|jpeg|png)$/i.test(filename)) {
    return res.status(400).json({
      message: "Invalid notice image filename."
    });
  }

  const imagePath = path.join(__dirname, "uploads", filename);

  res.sendFile(imagePath, (error) => {
    if (error && !res.headersSent) {
      res.status(error.statusCode === 404 ? 404 : 500).json({
        message: "Notice image could not be loaded."
      });
    }
  });
});


app.get("/api/routines", requireLogin, (req, res) => {
  try {
    let routines;

    if (req.user.role === "admin") {
      routines = db.prepare(`
        SELECT id, class_name AS className,
               section, image_filename AS imageFilename,
               created_at AS createdAt
        FROM routine_images
        ORDER BY class_name, section
      `).all();
    } else if (req.user.role === "student") {
    
      routines = db.prepare(`
        SELECT id, class_name AS className,
               section, image_filename AS imageFilename,
               created_at AS createdAt
        FROM routine_images
        WHERE class_name = ? AND section = ?
      `).all(
  req.user.student_class,
  req.user.section.replace("Section ", "").trim()
);
    } else {
      routines = db.prepare(`
        SELECT id, class_name AS className,
               section, image_filename AS imageFilename,
               created_at AS createdAt
        FROM routine_images
        ORDER BY class_name, section
      `).all();
    }

    res.json({ routines });
  } catch (error) {
    console.error("Routine loading error:", error);

    res.status(500).json({
      message: "Could not load class routines."
    });
  }
});


app.delete(
  "/api/routines/:id",
  requireLogin,
  requireRole("admin"),
  (req, res) => {
    const routineId = Number(req.params.id);

    if (!Number.isInteger(routineId) || routineId <= 0) {
      return res.status(400).json({
        message: "Invalid routine ID."
      });
    }

    try {
      const routine = db.prepare(`
        SELECT image_filename
        FROM routine_images
        WHERE id = ?
      `).get(routineId);

      if (!routine) {
        return res.status(404).json({
          message: "Routine not found."
        });
      }

      db.prepare(`
        DELETE FROM routine_images
        WHERE id = ?
      `).run(routineId);

      const imagePath = path.join(
        __dirname,
        "uploads",
        routine.image_filename
      );

      if (fs.existsSync(imagePath)) {
        fs.unlinkSync(imagePath);
      }

      res.json({
        message: "Class routine deleted successfully."
      });
    } catch (error) {
      console.error("Routine delete error:", error);

      res.status(500).json({
        message: "Routine delete failed."
      });
    }
  }
);


console.log("BULK PROMOTION ROUTE REGISTERED");
app.post(
  "/api/admin/promote-students",
  requireLogin,
  requireRole("admin"),
  (req, res) => {
    const { studentIds, fromClass, section, toClass } = req.body;

    if (
      !Array.isArray(studentIds) ||
      studentIds.length === 0 ||
      !fromClass ||
      !section
    ) {
      return res.status(400).json({
        message: "Student selection information is incomplete."
      });
    }

    const currentNumber = Number(
      String(fromClass).replace(/\D/g, "")
    );

    if (
      !Number.isInteger(currentNumber) ||
      currentNumber < 5 ||
      currentNumber > 10
    ) {
      return res.status(400).json({
        message: "Invalid current class."
      });
    }

    const expectedClass =
      currentNumber === 10 ? "" : `Class ${currentNumber + 1}`;

    if (
      currentNumber === 10
        ? Boolean(toClass)
        : toClass !== expectedClass
    ) {
      return res.status(400).json({
        message: "Invalid promotion destination."
      });
    }

    const ids = [...new Set(studentIds.map(Number))];

    if (
      ids.length !== studentIds.length ||
      ids.some(id => !Number.isInteger(id) || id <= 0)
    ) {
      return res.status(400).json({
        message: "Invalid student selection."
      });
    }

    try {
      const promoteStudents = db.transaction(() => {
        const getStudent = db.prepare(`
          SELECT id, role, student_class, section, graduation_status
          FROM users
          WHERE id = ?
        `);

        const removeMentor = db.prepare(`
          DELETE FROM student_mentor_links
          WHERE student_id = ?
        `);

              const promote = db.prepare(`
  UPDATE users
  SET student_class = ?,
      mentor = NULL,
      graduation_status = 'Active'
  WHERE id = ?
    AND role = 'student'
    AND student_class = ?
    AND section = ?
    AND graduation_status != 'Graduated'
`);
        const graduate = db.prepare(`
  UPDATE users
  SET mentor = NULL,
      graduation_status = 'Graduated'
  WHERE id = ?
    AND role = 'student'
    AND student_class = ?
    AND section = ?
    AND graduation_status != 'Graduated'
`);

        for (const id of ids) {
          const student = getStudent.get(id);
          console.log("PROMOTION CHECK:", {
  student,
  fromClass,
  section
});

          if (
            !student ||
            student.role !== "student" ||
            student.student_class !== fromClass ||
            student.section !== section ||
            student.graduation_status === "Graduated"
          ) {
            throw new Error(
              `Student ID ${id} is invalid or no longer eligible.`
            );
          }

          removeMentor.run(id);
let result;

if (currentNumber === 10) {
  result = graduate.run(id, fromClass, section);
} else {
  result = promote.run(
    expectedClass,
    id,
    fromClass,
    section
  );
}

if (result.changes !== 1) {
  throw new Error(
    `Student ID ${id} could not be promoted.`
  );
}
        }

        return ids.length;
      });

      const count = promoteStudents();
     


      res.json({
        success: true,
        message: currentNumber === 10
          ? `${count} student(s) graduated successfully.`
          : `${count} student(s) promoted to ${expectedClass} successfully.`
      });

    } catch (error) {
      console.error("Bulk promotion error:", error);

      res.status(400).json({
        message: error.message || "Student promotion failed."
      });
    }
  }
);



app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});


app.get(
  "/api/send-test-email",
  requireLogin,
  requireRole("admin"),
  async (req, res) => {
    const success = await sendParentEmail(
      process.env.GMAIL_USER,
      "Saint Rita School Portal - Test Email",
      "Congratulations! Your School Portal Gmail system is working successfully."
    );

    res.json({
      success,
      message: success
        ? "Test email sent successfully!"
        : "Test email could not be sent."
    });
  }
);

// ==================================================
// REGISTER
// ==================================================
app.post("/api/register", async (req, res) => {
  try {
    const fullName = cleanText(req.body.fullName, 100);
    const email = cleanText(req.body.email, 254).toLowerCase();
    const password = typeof req.body.password === "string"
      ? req.body.password : "";
    const role = cleanText(req.body.role, 20).toLowerCase();

    if (!fullName || !email || !password || !role) {
      return res.status(400).json({
        message: "Please fill in all required fields."
      });
    }

    if (fullName.length < 2) {
      return res.status(400).json({
        message: "Please enter your full name."
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        message: "Please enter a valid email address."
      });
    }

    if (password.length < 8 || password.length > 72) {
      return res.status(400).json({
        message: "Password must be 8–72 characters long."
      });
    }

    if (!["student", "teacher", "admin"].includes(role)) {
      return res.status(400).json({
        message: "Please choose a valid role."
      });
    }

    const studentClass = cleanText(req.body.studentClass, 20);
    const section = cleanText(req.body.section, 30);
    const rollNumber = cleanText(req.body.rollNumber, 30);
    const mentor = cleanText(req.body.mentor, 100);
    const subject = cleanText(req.body.subject, 100);
    const parentEmail = cleanText(req.body.parentEmail, 254).toLowerCase();

    if (role === "student") {
      const classes = [
        "Class 5", "Class 6", "Class 7",
        "Class 8", "Class 9", "Class 10"
      ];

      const sections = [
        "Section A", "Section B", "Section C",
        "Science", "Arts", "Commerce",
        "A", "B", "C"
      ];

      if (
        !classes.includes(studentClass) ||
        !sections.includes(section) ||
        !rollNumber ||
        !mentor ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail)
      ) {
        return res.status(400).json({
          message: "Students must provide valid class, section, roll number, mentor and parent email."
        });
      }
    }

    if (role === "teacher" && !subject) {
      return res.status(400).json({
        message: "Please enter your teaching subject."
      });
    }

    if (
      role === "admin" &&
      req.body.adminCode !== process.env.ADMIN_REGISTRATION_CODE
    ) {
      return res.status(403).json({
        message: "Invalid admin registration code."
      });
    }

    if (db.prepare("SELECT id FROM users WHERE email = ?").get(email)) {
      return res.status(409).json({
        message: "This email already has an account. Please log in."
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const joinCode = role === "teacher"
      ? createUniqueTeacherJoinCode()
      : null;

    const result = db.prepare(`
      INSERT INTO users (
        full_name, email, password_hash, role,
        student_class, section, roll_number,
        mentor, subject, join_code, parent_email
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      fullName, email, passwordHash, role,
      role === "student" ? studentClass : null,
      role === "student" ? section : null,
      role === "student" ? rollNumber : null,
      role === "student" ? mentor : null,
      role === "teacher" ? subject : null,
      joinCode,
      role === "student" ? parentEmail : null
    );

    res.status(201).json({
      message: "Registration successful! You can now log in.",
      userId: Number(result.lastInsertRowid)
    });

  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return res.status(409).json({
        message: "This email or Join Code already exists."
      });
    }

    return handleError(res, error, "Registration error");
  }
});
// ==================================================
// LOGIN
// ==================================================

// FORGOT PASSWORD RATE LIMITER
const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: "draft-7",
  legacyHeaders: false
});

// FORGOT PASSWORD API
app.post(
  "/api/forgot-password",
  forgotPasswordLimiter,
  async (req, res) => {
    try {
      const email = cleanText(req.body.email, 254).toLowerCase();

      if (!email) {
        return res.status(400).json({
          message: "Please enter your email address."
        });
      }

      const user = db.prepare(
        "SELECT id, email FROM users WHERE email = ?"
      ).get(email);

      if (user) {
        const token = createPasswordResetToken(user.id);

        const baseUrl = process.env.APP_BASE_URL.replace(/\/+$/, "");

        const resetLink =
          `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;

        try {
          await emailTransporter.sendMail({
            from: `"Saint Rita's High School" <${process.env.GMAIL_USER}>`,
            to: user.email,
            subject: "Reset Your Password - Saint Rita's High School",
            text: `Hello,

We received a request to reset your password.

Click the link below to create a new password:

${resetLink}

This link will expire in 15 minutes and can only be used once.

If you did not request this, please ignore this email.

Saint Rita's High School`
          });
        } catch (emailError) {
          db.prepare(
            "DELETE FROM password_resets WHERE user_id = ?"
          ).run(user.id);

          throw emailError;
        }
      }

      return res.json({
        success: true,
        message: "If an account exists with that email, a password reset link has been sent."
      });

    } catch (error) {
      console.error("Forgot password error:", error.message);

      return res.status(500).json({
        message: "Unable to process your request right now."
      });
    }
  }
);

// RESET PASSWORD API
app.post("/api/reset-password", async (req, res) => {
  try {
    const token =
      typeof req.body.token === "string" ? req.body.token : "";

    const password =
      typeof req.body.password === "string" ? req.body.password : "";

    if (!token || !password) {
      return res.status(400).json({
        message: "Token and new password are required."
      });
    }

    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({
        message: "Password must be between 8 and 128 characters."
      });
    }

    const tokenHash = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");

    const resetRecord = db.prepare(`
      SELECT user_id
      FROM password_resets
      WHERE token_hash = ? AND expires_at > ?
    `).get(tokenHash, Date.now());

    if (!resetRecord) {
      return res.status(400).json({
        message: "Invalid or expired password reset link."
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const updatePassword = db.transaction(() => {
      const currentReset = db.prepare(`
        SELECT user_id
        FROM password_resets
        WHERE user_id = ? AND token_hash = ? AND expires_at > ?
      `).get(resetRecord.user_id, tokenHash, Date.now());

      if (!currentReset) return false;

      db.prepare(`
        UPDATE users
        SET password_hash = ?
        WHERE id = ?
      `).run(passwordHash, resetRecord.user_id);

      db.prepare(`
        DELETE FROM password_resets
        WHERE user_id = ?
      `).run(resetRecord.user_id);

      db.prepare(`
        DELETE FROM auth_tokens
        WHERE user_id = ?
      `).run(resetRecord.user_id);

      return true;
    });

    const updated = updatePassword();

    if (!updated) {
      return res.status(400).json({
        message: "Invalid or expired password reset link."
      });
    }

    return res.json({
      success: true,
      message: "Password reset successful. Please log in again."
    });

  } catch (error) {
    console.error("Reset password error:", error.message);

    return res.status(500).json({
      message: "Unable to reset password right now."
    });
  }
});

app.post("/api/login", loginLimiter, async (req, res) => {
  try {
    const email = cleanText(req.body.email, 254).toLowerCase();

    const password = typeof req.body.password === "string"
      ? req.body.password
      : "";

    if (!email || !password) {
      return res.status(400).json({
        message: "Please enter your email and password."
      });
    }

    const user = db.prepare(
      "SELECT * FROM users WHERE email = ?"
    ).get(email);

    if (
      !user ||
      !(await bcrypt.compare(password, user.password_hash))
    ) {
      return res.status(401).json({
        message: "Invalid email or password."
      });
    }

    const token = createAuthToken(user.id);

    return res.json({
      message: "Login successful!",
      token,
      user: publicUser(user)
    });

  } catch (error) {
    return handleError(res, error, "Login error");
  }
});

app.post("/api/delete-account", requireLogin, async (req, res) => {
  try {
    const password =
      typeof req.body.password === "string" ? req.body.password : "";

    if (!password) {
      return res.status(400).json({
        message: "Please enter your current password."
      });
    }

    const user = db.prepare(
      "SELECT id, password_hash, role FROM users WHERE id = ?"
    ).get(req.user.id);

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({
        message: "Incorrect password. Account was not deleted."
      });
    }

    // Prevent deleting the last admin account.
    if (user.role === "admin") {
      const admins = db.prepare(
        "SELECT COUNT(*) AS count FROM users WHERE role = 'admin'"
      ).get();

      if (admins.count <= 1) {
        return res.status(400).json({
          message: "The last admin account cannot be deleted."
        });
      }
    }
db.prepare("DELETE FROM users WHERE id = ?").run(user.id);

return res.json({
  message: "Account deleted successfully."
});
  } catch (error) {
    return handleError(res, error, "Account deletion error");
  }
});

// ==================================================
// ADMIN: LIST TEACHERS, CLASSES, SECTIONS, STUDENTS
// ==================================================

app.get(
  "/api/admin/manage-users/teachers",
  requireLogin,
  requireRole("admin"),
  (req, res) => {
    try {
      const teachers = db.prepare(`
        SELECT id, full_name AS fullName, email, subject
        FROM users
        WHERE role = 'teacher'
        ORDER BY full_name COLLATE NOCASE
      `).all();

      res.json({ teachers });
    } catch (error) {
      return handleError(res, error, "Loading teachers error");
    }
  }
);

app.get(
  "/api/admin/manage-users/classes",
  requireLogin,
  requireRole("admin"),
  (req, res) => {
    try {
      const classes = db.prepare(`
        SELECT DISTINCT student_class AS className
        FROM users
        WHERE role = 'student'
          AND student_class IS NOT NULL
          AND TRIM(student_class) <> ''
        ORDER BY student_class
      `).all();

      res.json({ classes });
    } catch (error) {
      return handleError(res, error, "Loading classes error");
    }
  }
);

app.get(
  "/api/admin/manage-users/sections",
  requireLogin,
  requireRole("admin"),
  (req, res) => {
    try {
      const className = cleanText(req.query.className, 20);

      if (!className) {
        return res.status(400).json({
          message: "Please select a class."
        });
      }

      const sections = db.prepare(`
        SELECT DISTINCT section
        FROM users
        WHERE role = 'student'
          AND student_class = ?
          AND section IS NOT NULL
          AND TRIM(section) <> ''
        ORDER BY section
      `).all(className);

      res.json({ sections });
    } catch (error) {
      return handleError(res, error, "Loading sections error");
    }
  }
);

app.get(
  "/api/admin/manage-users/students",
  requireLogin,
  requireRole("admin"),
  (req, res) => {
    try {
      const className = cleanText(req.query.className, 20);
      const section = cleanText(req.query.section, 30);

      if (!className || !section) {
        return res.status(400).json({
          message: "Please select both class and section."
        });
      }

      const students = db.prepare(`
        SELECT
          u.id,
          u.full_name AS fullName,
          u.email,
          u.parent_email AS parentEmail,
          u.student_class AS studentClass,
          u.section,
          u.roll_number AS rollNumber,

          (
            SELECT COUNT(*)
            FROM attendance a
            WHERE a.student_id = u.id
              AND a.status = 'Present'
          ) AS presentCount,

          (
            SELECT COUNT(*)
            FROM attendance a
            WHERE a.student_id = u.id
              AND a.status = 'Absent'
          ) AS absentCount,

          (
            SELECT COUNT(*)
            FROM attendance a
            WHERE a.student_id = u.id
              AND a.status = 'Late'
          ) AS lateCount

        FROM users u
        WHERE u.role = 'student'
  AND u.student_class = ?
  AND u.section = ?
  AND COALESCE(u.graduation_status, 'Active') = 'Active'
        
        ORDER BY
          CASE
            WHEN u.roll_number GLOB '[0-9]*'
            THEN CAST(u.roll_number AS INTEGER)
            ELSE 999999
          END,
          u.full_name COLLATE NOCASE
      `).all(className, section);

      return res.json({ students });

    } catch (error) {
      return handleError(
        res,
        error,
        "Loading students error"
      );
    }
  }
);


app.get(
  "/api/admin/students/:studentId/attendance",
  requireLogin,
  requireRole("admin"),
  (req, res) => {
    try {
      const studentId = Number(req.params.studentId);
      const month = cleanText(req.query.month, 7);

      if (
        !Number.isInteger(studentId) ||
        studentId <= 0
      ) {
        return res.status(400).json({
          message: "Invalid student ID."
        });
      }

      if (!/^\d{4}-\d{2}$/.test(month)) {
        return res.status(400).json({
          message: "Please provide a valid month (YYYY-MM)."
        });
      }

      const student = db.prepare(`
        SELECT
          id,
          full_name AS fullName,
          parent_email AS parentEmail,
          student_class AS studentClass,
          section,
          roll_number AS rollNumber
        FROM users
        WHERE id = ?
          AND role = 'student'
      `).get(studentId);

      if (!student) {
        return res.status(404).json({
          message: "Student not found."
        });
      }

      const records = db.prepare(`
        SELECT
          attendance_date AS attendanceDate,
          status
        FROM attendance
        WHERE student_id = ?
          AND substr(attendance_date, 1, 7) = ?
        ORDER BY attendance_date ASC
      `).all(studentId, month);

      const summary = {
        totalDays: records.length,
        present: records.filter(
          item => item.status === "Present"
        ).length,
        absent: records.filter(
          item => item.status === "Absent"
        ).length,
        late: records.filter(
          item => item.status === "Late"
        ).length
      };

      return res.json({
        student,
        month,
        records,
        summary
      });

    } catch (error) {
      return handleError(
        res,
        error,
        "Student monthly attendance error"
      );
    }
  }
);

app.get(
  "/api/admin/manage-users/teachers",
  requireLogin,
  requireRole("admin"),
  (req, res) => {
    try {
      const teachers = db.prepare(`
        SELECT
          id,
          full_name AS fullName,
          email,
          subject
        FROM users
        WHERE role = 'teacher'
        ORDER BY full_name COLLATE NOCASE
      `).all();

      return res.json({ teachers });

    } catch (error) {
      return handleError(
        res,
        error,
        "Loading teachers error"
      );
    }
  }
);

// ==================================================
// CURRENT USER
// ==================================================

app.get("/api/me", requireLogin, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

app.put("/api/profile", requireLogin, (req, res) => {
  const body = req.body || {};
  const fullName = String(body.fullName || "").trim();

  if (!fullName || fullName.length > 100) {
    return res.status(400).json({
      message: "Please enter a valid full name."
    });
  }


if (req.user.role === "student") {
  const rollNumber = String(body.rollNumber || "").trim();

  if (!rollNumber || rollNumber.length > 30) {
    return res.status(400).json({
      message: "Please enter a valid roll number."
    });
  }

  db.prepare(`
    UPDATE users
    SET full_name = ?,
        roll_number = ?
    WHERE id = ? AND role = 'student'
  `).run(
    fullName,
    rollNumber,
    req.user.id
  );

} else if (req.user.role === "teacher") {

    const subject = String(body.subject || "").trim();

    if (!subject || subject.length > 100) {
      return res.status(400).json({
        message: "Please enter a valid teaching subject."
      });
    }

    db.prepare(`
      UPDATE users
      SET full_name = ?, subject = ?
      WHERE id = ? AND role = 'teacher'
    `).run(fullName, subject, req.user.id);

  } else {
    db.prepare(`
      UPDATE users
      SET full_name = ?
      WHERE id = ? AND role = 'admin'
    `).run(fullName, req.user.id);
  }

  const updatedUser = getUserById(req.user.id);

  res.json({
    message: "Information updated successfully!",
    user: publicUser(updatedUser)
  });
});

// ==================================================
// TEACHER JOIN CODE
// ==================================================

app.get("/api/teacher/join-code",
  requireLogin, requireRole("teacher"), (req, res) => {
    res.json({
      joinCode: req.user.join_code,
      teacherName: req.user.full_name
    });
  }
);

// ==================================================
// STUDENT MENTOR CONNECTION
// ==================================================

app.post("/api/student/connect-mentor",
  requireLogin, requireRole("student"), (req, res) => {
    const mentorName = cleanText(req.body.mentorName, 100);
    const joinCode = cleanText(req.body.joinCode, 20).toUpperCase();

    if (!mentorName || !joinCode) {
      return res.status(400).json({
        message: "Enter your mentor's full name and Join Code."
      });
    }

    const teacher = db.prepare(`
      SELECT id, full_name, subject FROM users
      WHERE role = 'teacher'
        AND full_name = ? COLLATE NOCASE
        AND join_code = ?
    `).get(mentorName, joinCode);

    if (!teacher) {
      return res.status(404).json({
        message: "Teacher name and Join Code do not match."
      });
    }

    const existing = db.prepare(`
      SELECT teacher_id FROM student_mentor_links WHERE student_id = ?
    `).get(req.user.id);

    if (existing) {
      if (existing.teacher_id === teacher.id) {
        return res.json({
          message: "You are already connected to this mentor.",
          teacherName: teacher.full_name
        });
      }
      return res.status(409).json({
        message: "You already have a mentor linked. Contact the administrator to change it."
      });
    }

    try {
      db.prepare(`
        INSERT INTO student_mentor_links (student_id, teacher_id)
        VALUES (?, ?)
      `).run(req.user.id, teacher.id);

      res.json({
        message: "Successfully connected to your mentor!",
        teacherName: teacher.full_name
      });
    } catch (error) {
      return handleError(res, error, "Mentor connection error");
    }
  }
);

app.get("/api/student/mentor",
  requireLogin, requireRole("student"), (req, res) => {
    const mentor = db.prepare(`
      SELECT u.id, u.full_name, u.email, u.subject, l.linked_at
      FROM student_mentor_links l
      JOIN users u ON u.id = l.teacher_id
      WHERE l.student_id = ? AND u.role = 'teacher'
    `).get(req.user.id);

    res.json({ mentor: mentor || null });
  }
);

// ==================================================
// TEACHER'S CONNECTED STUDENTS
// ==================================================

app.get("/api/teacher/students",
  requireLogin, requireRole("teacher"), (req, res) => {
    const students = db.prepare(`
      SELECT u.id, u.full_name, u.email,
        u.student_class, u.section, u.roll_number, l.linked_at
      FROM student_mentor_links l
      JOIN users u ON u.id = l.student_id
      WHERE l.teacher_id = ? AND u.role = 'student'
      ORDER BY u.student_class, u.section,
        CAST(u.roll_number AS INTEGER), u.full_name
    `).all(req.user.id);

    res.json({ students });
  }
);

// ==========================================
// TEACHER: GET ALL ACTIVE STUDENTS FOR EXAMS
// ==========================================

app.get(
  "/api/teacher/exam-students",
  requireLogin,
  requireRole("teacher"),
  (req, res) => {
    try {
      const students = db.prepare(`
        SELECT
          id,
          full_name,
          student_class,
          section,
          roll_number
        FROM users
        WHERE role = 'student'
          AND graduation_status = 'Active'
        ORDER BY
          CAST(
            REPLACE(student_class, 'Class ', '')
            AS INTEGER
          ),
          section,
          CAST(roll_number AS INTEGER),
          full_name
      `).all();

      return res.json({ students });

    } catch (error) {
      return handleError(
        res,
        error,
        "Load exam students error"
      );
    }
  }
);
// ==================================================
// ATTENDANCE SAVE / UPDATE
// ==================================================

app.post(
  "/api/attendance",
  requireLogin,
  requireRole("teacher"),
  async (req, res) => {
    const attendanceDate = req.body.attendanceDate || req.body.date;
    const records = req.body.records;

    if (!isValidDate(attendanceDate)) {
      return res.status(400).json({
        message: "Provide a valid date in YYYY-MM-DD format."
      });
    }

    if (
      !Array.isArray(records) ||
      records.length === 0 ||
      records.length > 500
    ) {
      return res.status(400).json({
        message: "Provide attendance records for your students."
      });
    }

    const allowed = new Set(["Present", "Absent", "Late"]);
    const seen = new Set();

    for (const record of records) {
      const studentId = Number(record?.studentId);

      if (
        !Number.isSafeInteger(studentId) ||
        studentId < 1 ||
        !allowed.has(record?.status) ||
        seen.has(studentId)
      ) {
        return res.status(400).json({
          message: "Attendance contains invalid or duplicate records."
        });
      }

      seen.add(studentId);
    }

    const linked = db.prepare(`
      SELECT 1 FROM student_mentor_links
      WHERE student_id = ? AND teacher_id = ?
    `);
       
const getStudent = db.prepare(`
  SELECT id, full_name, parent_email, student_class, section
  FROM users
  WHERE id = ? AND role = 'student'
`);


    const getPreviousAttendance = db.prepare(`
      SELECT status
      FROM attendance
      WHERE student_id = ? AND attendance_date = ?
    `);
  
const saveAttendance = db.prepare(`
  INSERT INTO attendance (
    student_id,
    teacher_id,
    attendance_date,
    status,
    student_class,
    section
  )
  VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT(student_id, attendance_date)
  DO UPDATE SET
    teacher_id = excluded.teacher_id,
    status = excluded.status,
    student_class = excluded.student_class,
    section = excluded.section,
    updated_at = CURRENT_TIMESTAMP
`);


    const pendingEmails = [];

    try {
      db.transaction(() => {
        for (const record of records) {
          const studentId = Number(record.studentId);

          if (!linked.get(studentId, req.user.id)) {
            const err = new Error(
              "You can only take attendance for your connected students."
            );
            err.statusCode = 403;
            throw err;
          }

          const student = getStudent.get(studentId);
          if (!student) {
  const err = new Error("Student not found.");
  err.statusCode = 404;
  throw err;
}
          if (
  student.student_class !== req.body.className ||
  student.section !== req.body.section
) {
  const err = new Error(
    "Student class or section does not match."
  );

  err.statusCode = 403;
  throw err;
}

          const previous = getPreviousAttendance.get(
            studentId,
            attendanceDate
          );

saveAttendance.run(
  studentId,
  req.user.id,
  attendanceDate,
  record.status,
  student.student_class,
  student.section
);

          // Send an alert only when attendance becomes Absent.
          // Re-saving an already Absent record will not send another email.
          if (
            record.status === "Absent" &&
            previous?.status !== "Absent" &&
            student?.parent_email
          ) {
            pendingEmails.push({
              parentEmail: student.parent_email,
              studentName: student.full_name,
              attendanceDate
            });
          }
        }
      })();

      // Send Parent Gmail alerts after attendance is saved.
      const emailResults = await Promise.all(
        pendingEmails.map(item =>
          sendParentEmail(
            item.parentEmail,
            "Student Absence Alert - Saint Rita's High School",
            
`Dear Parent / Guardian,

This is to inform you that ${item.studentName} has been marked Absent on ${item.attendanceDate}.

বাংলা:

সম্মানিত অভিভাবক,

আপনাকে জানানো যাচ্ছে যে, আপনার সন্তান ${item.studentName} তারিখ ${item.attendanceDate}-এ অনুপস্থিত হিসেবে চিহ্নিত হয়েছে।

Please contact the school if you need any clarification.

কোনো বিষয়ে বিস্তারিত জানতে অনুগ্রহ করে বিদ্যালয়ের সঙ্গে যোগাযোগ করুন।

Regards,
Saint Rita's High School

শুভেচ্ছান্তে,
সেন্ট রিটা'স হাই স্কুল`

          )
        )
      );

      const emailsSent = emailResults.filter(Boolean).length;
      const emailsFailed = emailResults.length - emailsSent;

      return res.json({
        message: "Attendance saved successfully.",
        savedCount: records.length,
        attendanceDate,
        parentEmailsSent: emailsSent,
        parentEmailsFailed: emailsFailed
      });

    } catch (error) {
      if (error.statusCode === 403) {
        return res.status(403).json({
          message: error.message
        });
      }

      return handleError(res, error, "Attendance save error");
    }
  }
);


// STUDENT AND TEACHER: Send a question to Admin
app.post(
  "/api/questions",
  requireLogin,
  requireRole("student", "teacher"),
  (req, res) => {
    try {
      const question = String(req.body.question || "").trim();

      if (!question || question.length > 2000) {
        return res.status(400).json({
          message: "Question must be between 1 and 2000 characters."
        });
      }

      const result = db.prepare(`
        INSERT INTO questions (student_id, question)
        VALUES (?, ?)
      `).run(req.user.id, question);

      return res.status(201).json({
        message: "Your question has been sent to Admin successfully.",
        questionId: result.lastInsertRowid
      });
    } catch (error) {
      return handleError(res, error, "Question submission error");
    }
  }
);

// ADMIN: View all student and teacher questions
app.get(
  "/api/questions",
  requireLogin,
  requireRole("admin"),
  (req, res) => {
    try {
      const questions = db.prepare(`
        SELECT
          q.id,
          q.student_id AS userId,
          u.full_name AS userName,
          u.role AS userRole,
          q.question,
          q.answer,
          q.status,
          q.created_at AS createdAt,
          q.answered_at AS answeredAt
        FROM questions q
        JOIN users u ON u.id = q.student_id
        ORDER BY q.created_at DESC
      `).all();

      return res.json({ questions });
    } catch (error) {
      return handleError(res, error, "Question loading error");
    }
  }
);

// STUDENT AND TEACHER: Delete their own pending question
app.delete(
  "/api/questions/:id",
  requireLogin,
  requireRole("student", "teacher"),
  (req, res) => {
    try {
      const questionId = Number(req.params.id);

      if (!Number.isSafeInteger(questionId) || questionId < 1) {
        return res.status(400).json({
          message: "Invalid question ID."
        });
      }

      const result = db.prepare(`
        DELETE FROM questions
        WHERE id = ?
          AND student_id = ?
          AND status = 'Pending'
      `).run(questionId, req.user.id);

      if (result.changes === 0) {
        return res.status(404).json({
          message: "Question not found or cannot be deleted."
        });
      }

      return res.json({
        message: "Question deleted successfully."
      });
    } catch (error) {
      return handleError(res, error, "Question deletion error");
    }
  }
);

// STUDENT AND TEACHER: Edit their own pending question
app.patch(
  "/api/questions/:id/edit",
  requireLogin,
  requireRole("student", "teacher"),
  (req, res) => {
    try {
      const questionId = Number(req.params.id);
      const question = String(req.body.question || "").trim();

      if (!Number.isSafeInteger(questionId) || questionId < 1) {
        return res.status(400).json({
          message: "Invalid question ID."
        });
      }

      if (!question || question.length > 2000) {
        return res.status(400).json({
          message: "Question must be between 1 and 2000 characters."
        });
      }

      const result = db.prepare(`
        UPDATE questions
        SET question = ?
        WHERE id = ?
          AND student_id = ?
          AND status = 'Pending'
      `).run(question, questionId, req.user.id);

      if (result.changes === 0) {
        return res.status(404).json({
          message: "Question not found or cannot be edited."
        });
      }

      return res.json({
        message: "Question updated successfully."
      });
    } catch (error) {
      return handleError(res, error, "Question editing error");
    }
  }
);


// ADMIN: Answer a question
app.patch(
  "/api/questions/:id",
  requireLogin,
  requireRole("admin"),
  (req, res) => {
    try {
      const questionId = Number(req.params.id);
      const answer = String(req.body.answer || "").trim();

      if (!Number.isSafeInteger(questionId) || questionId < 1) {
        return res.status(400).json({
          message: "Invalid question ID."
        });
      }

      if (!answer || answer.length > 2000) {
        return res.status(400).json({
          message: "Answer must be between 1 and 2000 characters."
        });
      }

      const result = db.prepare(`
        UPDATE questions
        SET answer = ?,
            status = 'Answered',
            answered_by = ?,
            answered_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(answer, req.user.id, questionId);

      if (result.changes === 0) {
        return res.status(404).json({
          message: "Question not found."
        });
      }

      return res.json({
        message: "Answer submitted successfully."
      });
    } catch (error) {
      return handleError(res, error, "Question answer error");
    }
  }
);

// STUDENT AND TEACHER: View their own questions and Admin replies
app.get(
  "/api/questions/mine",
  requireLogin,
  requireRole("student", "teacher"),
  (req, res) => {
    try {
      const questions = db.prepare(`
        SELECT
          id,
          question,
          answer,
          status,
          created_at AS createdAt,
          answered_at AS answeredAt
        FROM questions
        WHERE student_id = ?
        ORDER BY created_at DESC
      `).all(req.user.id);

      return res.json({ questions });
    } catch (error) {
      return handleError(res, error, "My questions loading error");
    }
  }
);

// ==================================================
// TEACHER ATTENDANCE REPORT
// ==================================================

app.get("/api/teacher/attendance",
  requireLogin, requireRole("teacher"), (req, res) => {
    const date = req.query.date;

    if (date && !isValidDate(date)) {
      return res.status(400).json({
        message: "Date must use YYYY-MM-DD format."
      });
    }

    const query = `
      SELECT a.id, a.student_id AS studentId,
        u.full_name AS studentName,
        u.student_class AS studentClass, u.section,
        u.roll_number AS rollNumber,
        a.attendance_date AS attendanceDate, a.status
      FROM attendance a
      JOIN users u ON u.id = a.student_id
      WHERE a.teacher_id = ? ${date ? "AND a.attendance_date = ?" : ""}
      ORDER BY a.attendance_date DESC, u.full_name
      LIMIT 1000
    `;

    const records = date
      ? db.prepare(query).all(req.user.id, date)
      : db.prepare(query).all(req.user.id);

    res.json({ records });
  }
);

// ==================================================
// STUDENT ATTENDANCE
// ==================================================

app.get("/api/student/attendance",
  requireLogin, requireRole("student"), (req, res) => {

    const records = db.prepare(`
      SELECT
        attendance_date AS attendanceDate,
        status
      FROM attendance
      WHERE student_id = ?
        AND student_class = ?
        AND section = ?
      ORDER BY attendance_date DESC
      LIMIT 365
    `).all(
      req.user.id,
      req.user.student_class,
      req.user.section
    );

    const summary = db.prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present,
        SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent,
        SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) AS late
      FROM attendance
      WHERE student_id = ?
        AND student_class = ?
        AND section = ?
    `).get(
      req.user.id,
      req.user.student_class,
      req.user.section
    );

    const total = Number(summary.total) || 0;
    const present = Number(summary.present) || 0;
    const absent = Number(summary.absent) || 0;
    const late = Number(summary.late) || 0;

    const attendancePercentage = total > 0
      ? Math.round(((present + late) / total) * 10000) / 100
      : 0;
    
    res.json({
      summary: {
        total,
        present,
        absent,
        late,
        attendancePercentage
      },
      records
    });
  }
);

app.post(
  "/api/teacher/exams",
  requireLogin,
  requireRole("teacher"),
  (req, res) => {
    try {
      const examName = cleanText(req.body.examName, 100);
      const examType = req.body.examType;
      const totalMarks = Number(req.body.totalMarks);
      const subject = cleanText(req.body.subject, 100);
      const className = cleanText(req.body.className, 30);
      const section = cleanText(req.body.section, 30);

      const allowedTypes = [
        "C.T",
        "S.T",
        "Half Yearly Examination",
        "Annual Examination"
      ];

      if (
        !examName ||
        !allowedTypes.includes(examType) ||
        !Number.isFinite(totalMarks) ||
        totalMarks <= 0 ||
        !subject ||
        !className ||
        !section
      ) {
        return res.status(400).json({
          message: "সব Exam information সঠিকভাবে পূরণ করো।"
        });
      }

      const studentCount = db.prepare(`
        SELECT COUNT(*) AS total
        FROM users
        WHERE role = 'student'
          AND student_class = ?
          AND section = ?
          AND graduation_status = 'Active'
      `).get(className, section).total;

      if (studentCount === 0) {
        return res.status(400).json({
          message: "এই Class ও Section-এ কোনো active student পাওয়া যায়নি।"
        });
      }

      const result = db.prepare(`
        INSERT INTO exams (
          exam_name,
          exam_type,
          total_marks,
          subject,
          class_name,
          section,
          created_by
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        examName,
        examType,
        totalMarks,
        subject,
        className,
        section,
        req.user.id
      );

      return res.status(201).json({
        message: "Exam সফলভাবে তৈরি হয়েছে।",
        examId: Number(result.lastInsertRowid),
        studentCount
      });

    } catch (error) {
      return handleError(res, error, "Create exam error");
    }
  }
);
// ==========================================
// TEACHER: LOAD STUDENTS FOR AN EXAM
// ==========================================

app.get(
  "/api/teacher/exams/:examId/students",
  requireLogin,
  requireRole("teacher"),
  (req, res) => {
    try {
      const examId = Number(req.params.examId);

      if (!Number.isSafeInteger(examId) || examId <= 0) {
        return res.status(400).json({
          message: "Invalid exam ID."
        });
      }

      const exam = db.prepare(`
        SELECT *
        FROM exams
        WHERE id = ? AND created_by = ?
      `).get(examId, req.user.id);

      if (!exam) {
        return res.status(404).json({
          message: "Exam পাওয়া যায়নি।"
        });
      }

      const students = db.prepare(`
        SELECT
          u.id,
          u.full_name,
          u.roll_number,
          em.marks_obtained
        FROM users u
        LEFT JOIN exam_marks em
          ON em.student_id = u.id
          AND em.exam_id = ?
        WHERE u.role = 'student'
          AND u.student_class = ?
          AND u.section = ?
          AND u.graduation_status = 'Active'
        ORDER BY u.roll_number, u.full_name
      `).all(
        examId,
        exam.class_name,
        exam.section
      );

      return res.json({ exam, students });

    } catch (error) {
      return handleError(res, error, "Load exam students error");
    }
  }
);


// ==========================================
// TEACHER: SAVE EXAM MARKS
// ==========================================

app.post(
  "/api/teacher/exams/:examId/marks",
  requireLogin,
  requireRole("teacher"),
  (req, res) => {
    try {
      const examId = Number(req.params.examId);
      const { marks } = req.body;

      if (
        !Number.isSafeInteger(examId) ||
        examId <= 0 ||
        !Array.isArray(marks) ||
        marks.length === 0
      ) {
        return res.status(400).json({
          message: "Valid exam এবং student marks দিতে হবে।"
        });
      }

      const exam = db.prepare(`
        SELECT *
        FROM exams
        WHERE id = ? AND created_by = ?
      `).get(examId, req.user.id);

      if (!exam) {
        return res.status(404).json({
          message: "Exam পাওয়া যায়নি।"
        });
      }

      const ids = marks.map(item => Number(item.studentId));

      if (
        ids.some(id => !Number.isSafeInteger(id) || id <= 0) ||
        new Set(ids).size !== ids.length
      ) {
        return res.status(400).json({
          message: "Invalid বা duplicate student selection."
        });
      }

      const saveMarks = db.transaction(() => {
        const students = db.prepare(`
          SELECT id
          FROM users
          WHERE role = 'student'
            AND student_class = ?
            AND section = ?
            AND graduation_status = 'Active'
            AND id IN (${ids.map(() => "?").join(", ")})
        `).all(exam.class_name, exam.section, ...ids);

        if (students.length !== ids.length) {
          throw new Error(
            "কিছু student এই Exam-এর Class বা Section-এর অন্তর্ভুক্ত নয়।"
          );
        }

        const save = db.prepare(`
          INSERT INTO exam_marks (
            exam_id,
            student_id,
            marks_obtained,
            entered_by
          )
          VALUES (?, ?, ?, ?)
          ON CONFLICT(exam_id, student_id)
          DO UPDATE SET
            marks_obtained = excluded.marks_obtained,
            entered_by = excluded.entered_by,
            updated_at = CURRENT_TIMESTAMP
        `);

        for (const item of marks) {
          const studentId = Number(item.studentId);
          const obtained = Number(item.marksObtained);

          if (
            item.marksObtained === "" ||
            !Number.isFinite(obtained) ||
            obtained < 0 ||
            obtained > exam.total_marks
          ) {
            throw new Error(
              "প্রত্যেক Student-এর নম্বর 0 থেকে Total Marks-এর মধ্যে হতে হবে।"
            );
          }

          save.run(
            examId,
            studentId,
            obtained,
            req.user.id
          );
        }

        return students.length;
      });

      const savedCount = saveMarks();

      return res.json({
        message: `${savedCount} জন Student-এর Marks সফলভাবে Save হয়েছে।`,
        savedCount
      });

    } catch (error) {
      if (
        error.message.includes("Student") ||
        error.message.includes("student") ||
        error.message.includes("নম্বর")
      ) {
        return res.status(400).json({
          message: error.message
        });
      }

      return handleError(res, error, "Save exam marks error");
    }
  }
);
// ==================================================
// TEACHER RESULTS: CREATE / UPDATE
// ==================================================

app.post("/api/teacher/results",
  requireLogin, requireRole("teacher"), (req, res) => {
    const studentId = Number(req.body.studentId);
    const examName = cleanText(req.body.examName, 100);
    const subject = cleanText(req.body.subject, 100);
    const marksObtained = Number(req.body.marksObtained);
    const totalMarks = Number(req.body.totalMarks);
    const remarks = cleanText(req.body.remarks, 500);

    if (!Number.isSafeInteger(studentId) || studentId < 1 ||
        !examName || !subject ||
        !Number.isFinite(marksObtained) ||
        !Number.isFinite(totalMarks) ||
        totalMarks <= 0 || marksObtained < 0 ||
        marksObtained > totalMarks) {
      return res.status(400).json({
        message: "Provide a valid student, exam, subject and marks."
      });
    }

    const linked = db.prepare(`
      SELECT 1 FROM student_mentor_links
      WHERE student_id = ? AND teacher_id = ?
    `).get(studentId, req.user.id);

    if (!linked) {
      return res.status(403).json({
        message: "You can only enter results for your connected students."
      });
    }

    const grade = calculateGrade((marksObtained / totalMarks) * 100);

    try {
      db.prepare(`
        INSERT INTO results (
          student_id, exam_name, subject, marks_obtained,
          total_marks, grade, remarks, entered_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(student_id, exam_name, subject)
        DO UPDATE SET marks_obtained = excluded.marks_obtained,
          total_marks = excluded.total_marks,
          grade = excluded.grade,
          remarks = excluded.remarks,
          entered_by = excluded.entered_by,
          updated_at = CURRENT_TIMESTAMP
      `).run(
        studentId, examName, subject, marksObtained,
        totalMarks, grade, remarks || null, req.user.id
      );

      res.json({ message: "Student result saved successfully.", grade });
    } catch (error) {
      return handleError(res, error, "Save result error");
    }
  }
);

// ==================================================
// TEACHER VIEWS RESULTS
// ==================================================

app.get("/api/teacher/results",
  requireLogin, requireRole("teacher"), (req, res) => {
    const studentId = req.query.studentId;
    let results;

    if (studentId !== undefined) {
      const id = Number(studentId);

      if (!Number.isSafeInteger(id) || id < 1) {
        return res.status(400).json({ message: "Invalid student ID." });
      }

      const linked = db.prepare(`
        SELECT 1 FROM student_mentor_links
        WHERE student_id = ? AND teacher_id = ?
      `).get(id, req.user.id);

      if (!linked) {
        return res.status(403).json({
          message: "You can only view results for your connected students."
        });
      }

      results = db.prepare(`
        SELECT r.id, r.student_id AS studentId,
          u.full_name AS studentName,
          u.student_class AS studentClass, u.section,
          u.roll_number AS rollNumber,
          r.exam_name AS examName, r.subject,
          r.marks_obtained AS marksObtained,
          r.total_marks AS totalMarks, r.grade, r.remarks,
          r.created_at AS createdAt, r.updated_at AS updatedAt
        FROM results r JOIN users u ON u.id = r.student_id
        WHERE r.student_id = ?
        ORDER BY r.exam_name, r.subject
      `).all(id);
    } else {
      results = db.prepare(`
        SELECT r.id, r.student_id AS studentId,
          u.full_name AS studentName,
          u.student_class AS studentClass, u.section,
          u.roll_number AS rollNumber,
          r.exam_name AS examName, r.subject,
          r.marks_obtained AS marksObtained,
          r.total_marks AS totalMarks, r.grade, r.remarks,
          r.created_at AS createdAt, r.updated_at AS updatedAt
        FROM results r
        JOIN users u ON u.id = r.student_id
        JOIN student_mentor_links l ON l.student_id = u.id
        WHERE l.teacher_id = ?
        ORDER BY u.student_class, u.section, r.exam_name, r.subject
        LIMIT 1000
      `).all(req.user.id);
    }

    res.json({ results });
  }
);

// ==================================================
// STUDENT RESULTS
// ==================================================
app.get(
  "/api/student/results",
  requireLogin,
  requireRole("student"),
  (req, res) => {
    try {
      // Old results
      const oldResults = db.prepare(`
        SELECT
          id,
          exam_name AS examName,
          'Previous Result' AS examType,
          subject,
          marks_obtained AS marksObtained,
          total_marks AS totalMarks,
          grade,
          remarks,
          created_at AS createdAt,
          updated_at AS updatedAt
        FROM results
        WHERE student_id = ?
  AND exam_id IS NULL
      `).all(req.user.id);

      // New exam results
      const examResults = db.prepare(`
        SELECT
          em.id,
          e.exam_name AS examName,
          e.exam_type AS examType,
          e.subject,
          em.marks_obtained AS marksObtained,
          e.total_marks AS totalMarks,
          NULL AS grade,
          NULL AS remarks,
          em.created_at AS createdAt,
          em.updated_at AS updatedAt
        FROM exam_marks em
        JOIN exams e ON e.id = em.exam_id
        WHERE em.student_id = ?
AND e.class_name = (
  SELECT student_class
  FROM users
  WHERE id = ?
)
AND e.section = (
  SELECT section
  FROM users
  WHERE id = ?
)
      `).all(req.user.id, req.user.id, req.user.id);

      // Calculate grades for new exam results
      const formattedExamResults = examResults.map(item => ({
        ...item,
        grade: calculateGrade(
          (item.marksObtained / item.totalMarks) * 100
        )
      }));

      // Combine both result systems
      const results = [
        ...oldResults,
        ...formattedExamResults
      ].sort((a, b) =>
        String(b.createdAt).localeCompare(String(a.createdAt))
      );

      const totalObtained = results.reduce(
        (sum, item) => sum + Number(item.marksObtained), 0
      );

      const totalPossible = results.reduce(
        (sum, item) => sum + Number(item.totalMarks), 0
      );

      return res.json({
        results,
        summary: {
          totalSubjects: results.length,
          totalObtained,
          totalPossible,
          percentage: totalPossible
            ? Math.round(
                (totalObtained / totalPossible) * 10000
              ) / 100
            : 0
        },
        message: results.length
          ? "Results loaded successfully."
          : "No results have been published yet."
      });

    } catch (error) {
      return handleError(
        res,
        error,
        "Student results error"
      );
    }
  }
);

// ADMIN: GET ALL RESULTS OF A SELECTED STUDENT
app.get(
  "/api/admin/students/:studentId/results",
  requireLogin,
  requireRole("admin"),
  (req, res) => {
    try {
      const studentId = Number(req.params.studentId);

      if (!Number.isInteger(studentId) || studentId <= 0) {
        return res.status(400).json({
          message: "Invalid student ID."
        });
      }

      const student = db.prepare(`
        SELECT id, full_name, student_class, section, roll_number
        FROM users
        WHERE id = ? AND role = 'student'
      `).get(studentId);

      if (!student) {
        return res.status(404).json({
          message: "Student not found."
        });
      }

      // Previous / legacy results
      const oldResults = db.prepare(`
        SELECT
          id,
          exam_name AS examName,
          'Previous Result' AS examType,
          subject,
          marks_obtained AS marksObtained,
          total_marks AS totalMarks,
          grade,
          remarks,
          created_at AS createdAt,
          updated_at AS updatedAt
        FROM results
        WHERE student_id = ?
          AND exam_id IS NULL
      `).all(studentId);

      // All exam results, including results from previous classes
      const examResults = db.prepare(`
        SELECT
          em.id,
          e.id AS examId,
          e.exam_name AS examName,
          e.exam_type AS examType,
          e.subject,
          em.marks_obtained AS marksObtained,
          e.total_marks AS totalMarks,
          NULL AS grade,
          NULL AS remarks,
          em.created_at AS createdAt,
          em.updated_at AS updatedAt
        FROM exam_marks em
        JOIN exams e ON e.id = em.exam_id
        WHERE em.student_id = ?
      `).all(studentId);

      const formattedExamResults = examResults.map(item => ({
        ...item,
        grade: calculateGrade(
          (Number(item.marksObtained) / Number(item.totalMarks)) * 100
        )
      }));

      const results = [
        ...oldResults,
        ...formattedExamResults
      ].sort((a, b) =>
        String(b.createdAt).localeCompare(String(a.createdAt))
      );

      return res.json({
        student,
        results,
        message: results.length
          ? "Student results loaded successfully."
          : "No results found for this student."
      });

    } catch (error) {
      return handleError(
        res,
        error,
        "Admin student results error"
      );
    }
  }
);

// ==================================================
// SCHOOL NOTICES
// ==================================================

app.get("/api/notices", requireLogin, (req, res) => {
  const audience = req.user.role === "admin"
    ? ["all", "student", "teacher"]
    : ["all", req.user.role];

  const placeholders = audience.map(() => "?").join(", ");

  const notices = db.prepare(`
    SELECT n.id, n.title, n.content, n.audience,
     n.image_filename AS imageFilename,
      n.created_at AS createdAt, u.full_name AS createdBy
    FROM school_notices n
    LEFT JOIN users u ON u.id = n.created_by
    WHERE n.audience IN (${placeholders})
    ORDER BY n.created_at DESC LIMIT 200
  `).all(...audience);

  res.json({ notices, records: notices });
});

app.post(
  "/api/notices",
  requireLogin,
  requireRole("admin"),
  noticeUpload.single("noticeImage"),
  (req, res) => {
    const title = cleanText(req.body.title, 150);
    const audience = cleanText(req.body.audience || "all", 20).toLowerCase();
if (!title) {
  return res.status(400).json({
    message: "Notice title is required."
  });
}

if (!req.file) {
  return res.status(400).json({
    message: "Please upload a notice picture."
  });
}

    if (!["all", "student", "teacher"].includes(audience)) {
      return res.status(400).json({ message: "Invalid notice audience." });
    }
const imageFilename = req.file ? req.file.filename : null;

const result = db.prepare(`
  INSERT INTO school_notices
    (title, content, audience, created_by, image_filename)
  VALUES (?, ?, ?, ?, ?)
`).run(
  title,
  "",
  audience,
  req.user.id,
  imageFilename
);
    res.status(201).json({
      message: "School notice published successfully.",
      noticeId: Number(result.lastInsertRowid)
    });
  }
);


app.post(
  "/api/routines",
  requireLogin,
  requireRole("admin"),
  routineUpload.single("routineImage"),
  (req, res) => {
    const className = cleanText(req.body.className, 30);
    const section = cleanText(req.body.section, 20);

    if (!className || !section) {
      return res.status(400).json({
        message: "Class and section are required."
      });
    }

    if (!req.file) {
      return res.status(400).json({
        message: "Please upload a routine picture."
      });
    }

    const validClasses = [
      "Class 5", "Class 6", "Class 7",
      "Class 8", "Class 9", "Class 10"
    ];

    if (!validClasses.includes(className)) {
      return res.status(400).json({
        message: "Invalid class selected."
      });
    }

    const validSections = ["A", "B", "C", "D"];

    if (!validSections.includes(section)) {
      return res.status(400).json({
        message: "Invalid section selected."
      });
    }

    const imageFilename = req.file.filename;

    try {
      const existing = db.prepare(`
        SELECT image_filename
        FROM routine_images
        WHERE class_name = ? AND section = ?
      `).get(className, section);

      db.prepare(`
        INSERT INTO routine_images
          (class_name, section, image_filename, uploaded_by)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(class_name, section)
        DO UPDATE SET
          image_filename = excluded.image_filename,
          uploaded_by = excluded.uploaded_by,
          created_at = CURRENT_TIMESTAMP
      `).run(className, section, imageFilename, req.user.id);

      if (existing) {
        const oldPath = path.join(
          __dirname, "uploads", existing.image_filename
        );

        if (fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
      }

      res.status(201).json({
        message: "Class routine published successfully."
      });
    } catch (error) {
      const newPath = path.join(__dirname, "uploads", imageFilename);

      if (fs.existsSync(newPath)) {
        fs.unlinkSync(newPath);
      }

      console.error("Routine publish error:", error);

      res.status(500).json({
        message: "Routine publish failed."
      });
    }
  }
);


app.delete("/api/notices/:id",
  requireLogin, requireRole("admin"), (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ message: "Invalid notice ID." });
    }

    const result = db.prepare(
      "DELETE FROM school_notices WHERE id = ?"
    ).run(id);

    if (!result.changes) {
      return res.status(404).json({ message: "Notice not found." });
    }

    res.json({ message: "Notice deleted successfully." });
  }
);

// ==================================================
// CLASS ROUTINE - COMMON HANDLER
// ==================================================

function getRoutineRecords(user) {
  const baseQuery = `
    SELECT r.id,
      r.class_name AS className,
      r.class_name AS studentClass,
      r.section,
      r.day_of_week AS dayOfWeek,
      r.day_of_week AS day,
      r.start_time AS startTime,
      r.end_time AS endTime,
      r.subject, r.room,
      u.full_name AS teacherName
    FROM class_routine r
    LEFT JOIN users u ON u.id = r.teacher_id
  `;

  
  
if (user.role === "student") {
  const normalizeSection = (value) =>
    String(value || "")
      .trim()
      .toLowerCase()
      .replace(/^section\s+/, "");

  const normalizeClass = (value) =>
    String(value || "")
      .trim()
      .toLowerCase()
      .replace(/^class\s+/, "");

  const routines = db.prepare(`
    ${baseQuery}
    ORDER BY ${routineOrder}, r.start_time
  `).all();

  const studentClass = normalizeClass(user.student_class);
  const studentSection = normalizeSection(user.section);

  return routines.filter(
    (routine) =>
      normalizeClass(routine.className) === studentClass &&
      normalizeSection(routine.section) === studentSection
  );
}


  if (user.role === "teacher") {
    return db.prepare(`
      ${baseQuery}
      WHERE r.teacher_id = ?
      ORDER BY r.class_name, r.section, ${routineOrder}, r.start_time
      LIMIT 1000
    `).all(user.id);
  }

  return db.prepare(`
    ${baseQuery}
    ORDER BY r.class_name, r.section, ${routineOrder}, r.start_time
    LIMIT 1000
  `).all();
}

function sendRoutine(req, res) {
  try {
    const routines = getRoutineRecords(req.user);
    // Return both property names for frontend compatibility.
    res.json({ routines, records: routines });
  } catch (error) {
    return handleError(res, error, "Class routine loading error");
  }
}

// Existing route
app.get("/api/routine", requireLogin, sendRoutine);

// Alias for student frontend if it requests this URL
app.get("/api/student/routine",
  requireLogin, requireRole("student"), sendRoutine);

// Additional alias some frontends use
app.get("/api/class-routine", requireLogin, sendRoutine);

// ==================================================
// ADMIN CREATES / DELETES CLASS ROUTINE
// ==================================================

app.post("/api/routine",
  requireLogin, requireRole("admin"), (req, res) => {
    const className = cleanText(
      req.body.className || req.body.studentClass, 20
    );
    const section = cleanText(req.body.section, 30);
    const dayOfWeek = cleanText(
      req.body.dayOfWeek || req.body.day, 15
    );
    const startTime = cleanText(req.body.startTime, 5);
    const endTime = cleanText(req.body.endTime, 5);
    const subject = cleanText(req.body.subject, 100);
    const room = cleanText(req.body.room, 50);
    const teacherId = req.body.teacherId
      ? Number(req.body.teacherId) : null;

    const validDays = [
      "Monday", "Tuesday", "Wednesday", "Thursday",
      "Friday", "Saturday", "Sunday"
    ];

    if (!className || !section || !validDays.includes(dayOfWeek) ||
        !isValidTime(startTime) || !isValidTime(endTime) ||
        startTime >= endTime || !subject) {
      return res.status(400).json({
        message: "Please provide valid routine details."
      });
    }

    if (teacherId !== null) {
      if (!Number.isSafeInteger(teacherId) || teacherId < 1) {
        return res.status(400).json({ message: "Invalid teacher ID." });
      }

      const teacher = db.prepare(`
        SELECT id FROM users WHERE id = ? AND role = 'teacher'
      `).get(teacherId);

      if (!teacher) {
        return res.status(400).json({
          message: "The selected teacher does not exist."
        });
      }
    }

    try {
      const result = db.prepare(`
        INSERT INTO class_routine (
          class_name, section, day_of_week,
          start_time, end_time, subject, room, teacher_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        className, section, dayOfWeek, startTime,
        endTime, subject, room || null, teacherId
      );

      res.status(201).json({
        message: "Class routine added successfully.",
        routineId: Number(result.lastInsertRowid)
      });
    } catch (error) {
      return handleError(res, error, "Create routine error");
    }
  }
);

app.delete("/api/routine/:id",
  requireLogin, requireRole("admin"), (req, res) => {
   
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ message: "Invalid routine ID." });
    }

    const result = db.prepare(
      "DELETE FROM class_routine WHERE id = ?"
    ).run(id);

    if (!result.changes) {
      return res.status(404).json({
        message: "Routine entry not found."
      });
    }

    res.json({ message: "Routine entry deleted successfully." });
  }
);

app.delete(
  "/api/routine/class-section",
  requireLogin,
  requireRole("admin"),
  (req, res) => {
    try {
      const { className, section } = req.body || {};

      if (
        typeof className !== "string" ||
        !className.trim() ||
        typeof section !== "string" ||
        !section.trim()
      ) {
        return res.status(400).json({
          message: "Class and Section are required."
        });
      }

      const result = db.prepare(`
        DELETE FROM class_routine
        WHERE LOWER(TRIM(class_name)) = LOWER(TRIM(?))
          AND LOWER(TRIM(section)) = LOWER(TRIM(?))
      `).run(className.trim(), section.trim());

      return res.json({
        message: `Deleted ${result.changes} routine period(s).`,
        deletedCount: result.changes
      });
    } catch (error) {
      console.error("Delete complete routine error:", error);

      return res.status(500).json({
        message: "Could not delete the complete routine."
      });
    }
  }
);

// ==================================================
// ASSIGNMENTS - COMMON HANDLER
// ==================================================


function getAssignmentRecords(user) {
  const baseQuery = `
    SELECT
      a.id,
      a.class_name AS className,
      a.class_name AS studentClass,
      a.section,
      a.subject,
      a.title,
      a.description,
      a.due_date AS dueDate,
      a.created_at AS createdAt,
      u.full_name AS teacherName
    FROM assignments a
    JOIN users u ON u.id = a.teacher_id
  `;

  if (user.role === "student") {
    const normalizeSection = (value) =>
      String(value || "")
        .trim()
        .toLowerCase()
        .replace(/^section\s+/, "");

    const normalizeClass = (value) =>
      String(value || "")
        .trim()
        .toLowerCase()
        .replace(/^class\s+/, "");

    const assignments = db.prepare(`
      ${baseQuery}
      ORDER BY a.created_at DESC
      LIMIT 500
    `).all();

    return assignments.filter((assignment) =>
      normalizeClass(assignment.className) ===
        normalizeClass(user.student_class) &&
      normalizeSection(assignment.section) ===
        normalizeSection(user.section)
    );
  }

  if (user.role === "teacher") {
    return db.prepare(`
      ${baseQuery}
      WHERE a.teacher_id = ?
      ORDER BY a.created_at DESC
      LIMIT 300
    `).all(user.id);
  }

  return db.prepare(`
    ${baseQuery}
    ORDER BY a.created_at DESC
    LIMIT 500
  `).all();
}

function sendAssignments(req, res) {
  try {
    const assignments = getAssignmentRecords(req.user);
    res.json({ assignments, records: assignments });
  } catch (error) {
    return handleError(res, error, "Assignments loading error");
  }
}


// Existing route
app.get("/api/assignments", requireLogin, sendAssignments);

app.get("/api/debug/assignments", requireLogin, (req, res) => {
  try {
    const student = {
      id: req.user.id,
      role: req.user.role,
      studentClass: req.user.student_class,
      section: req.user.section
    };

    const savedAssignments = db.prepare(`
      SELECT id, teacher_id AS teacherId,
        class_name AS className,
        section, subject, title
      FROM assignments
      ORDER BY id DESC
      LIMIT 100
    `).all();

    console.log("Assignment Debug:", {
      student,
      savedAssignments
    });

    res.json({ student, savedAssignments });
  } catch (error) {
    return handleError(res, error, "Assignment debug error");
  }
});


// Alias for student frontend
app.get("/api/student/assignments",
  requireLogin, requireRole("student"), sendAssignments);

// ==================================================
// TEACHER CREATES ASSIGNMENT
// ==================================================

 app.post("/api/assignments",
  requireLogin, requireRole("teacher"), (req, res) => {
    const className = cleanText(
      req.body.className || req.body.studentClass, 20
    );
    const section = cleanText(req.body.section, 30);
    const subject = cleanText(req.body.subject, 100);
    const title = cleanText(req.body.title, 150);
    const description = cleanText(req.body.description, 5000);
    const dueDate = req.body.dueDate
      ? cleanText(req.body.dueDate, 10) : null;

    if (!className || !section || !subject || !title) {
      return res.status(400).json({
        message: "Class, Section, Subject and Assignment Title are required."
      });
    }

    if (dueDate && !isValidDate(dueDate)) {
      return res.status(400).json({
        message: "Due Date must use YYYY-MM-DD format."
      });
    }

    try {
      const result = db.prepare(`
        INSERT INTO assignments (
          teacher_id, class_name, section,
          subject, title, description, due_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        req.user.id, className, section, subject,
        title, description || null, dueDate
      );

      res.status(201).json({
        message: "Assignment published successfully.",
        assignmentId: Number(result.lastInsertRowid)
      });
    } catch (error) {
      return handleError(res, error, "Create assignment error");
    }
  }
);

app.delete("/api/assignments/:id",
  requireLogin, requireRole("teacher"), (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ message: "Invalid assignment ID." });
    }

    const result = db.prepare(`
      DELETE FROM assignments WHERE id = ? AND teacher_id = ?
    `).run(id, req.user.id);

    if (!result.changes) {
      return res.status(404).json({
        message: "Assignment not found or you do not own it."
      });
    }

    res.json({ message: "Assignment deleted successfully." });
  }
);

// ==================================================
// LOGOUT
// ==================================================
app.post("/api/logout", (req, res) => {
  try {
    const authHeader = req.headers.authorization || "";

    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";

    if (token && /^[a-f0-9]{64}$/i.test(token)) {
      const tokenHash = crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");

      db.prepare(`
        DELETE FROM auth_tokens
        WHERE token_hash = ?
      `).run(tokenHash);
    }

    return res.json({
      message: "Logged out successfully."
    });
  } catch (error) {
    return handleError(res, error, "Logout error");
  }
});
// ==================================================
// COMPATIBILITY ROUTES FOR DASHBOARD
// ==================================================

// Class Routine
app.get(
  "/api/teacher/routine",
  requireLogin,
  requireRole("teacher"),
  sendRoutine
);

app.get(
  "/api/admin/routine",
  requireLogin,
  requireRole("admin"),
  sendRoutine
);

// Assignments
app.get(
  "/api/teacher/assignments",
  requireLogin,
  requireRole("teacher"),
  sendAssignments
);

app.get(
  "/api/admin/assignments",
  requireLogin,
  requireRole("admin"),
  sendAssignments
);


// Results for Admin
app.get(
  "/api/admin/results",
  requireLogin,
  requireRole("admin"),
  (req, res) => {
    try {
      const results = db.prepare(`
        SELECT
          r.id,
          r.student_id AS studentId,
          u.full_name AS studentName,
          u.student_class AS studentClass,
          u.section,
          u.roll_number AS rollNumber,
          r.exam_name AS examName,
          r.subject,
          r.marks_obtained AS marksObtained,
          r.total_marks AS totalMarks,
          r.grade,
          r.remarks,
          r.created_at AS createdAt
        FROM results r
        JOIN users u ON u.id = r.student_id
        ORDER BY r.created_at DESC
        LIMIT 1000
      `).all();

      res.json({ results, records: results });
    } catch (error) {
      return handleError(res, error, "Admin results loading error");
    }
  }
);
// ==================================================
// ADMIN: DELETE STUDENT OR TEACHER ACCOUNT
// ==================================================

app.delete(
  "/api/admin/manage-users/:id",
  requireLogin,
  requireRole("admin"),
  (req, res) => {
    try {
      const userId = Number(req.params.id);

      if (!Number.isSafeInteger(userId) || userId <= 0) {
        return res.status(400).json({
          message: "Invalid account ID."
        });
      }

      const targetUser = db.prepare(`
        SELECT id, full_name, role
        FROM users
        WHERE id = ?
      `).get(userId);

      if (!targetUser) {
        return res.status(404).json({
          message: "Account not found."
        });
      }

      if (!["student", "teacher"].includes(targetUser.role)) {
        return res.status(403).json({
          message: "Only student and teacher accounts can be deleted here."
        });
      }

      const deleteUser = db.transaction(() => {
        db.prepare("DELETE FROM users WHERE id = ?").run(userId);
      });

      deleteUser();

      return res.json({
        message: `${targetUser.role === "student" ? "Student" : "Teacher"} account deleted successfully.`
      });
    } catch (error) {
      console.error("Admin delete user error:", error);

      return res.status(500).json({
        message: "Account could not be deleted. Check related database records."
      });
    }
  }
);

// ==================================================
// GENERAL ERROR HANDLER
// ==================================================

app.use((error, req, res, next) => {
  if (error instanceof SyntaxError && "body" in error) {
    return res.status(400).json({
      message: "Invalid JSON request body."
    });
  }

  console.error("Unexpected server error:", error);
  res.status(500).json({ message: "Internal server error." });
});


/* ===============================
   NOTICE BOARD API
================================ */

// Get all notices for logged-in users
app.get("/api/notices", requireLogin, (req, res) => {
  try {
    const notices = db.prepare(`
      SELECT
        n.id,
        n.title,
        n.content,
        n.created_at AS createdAt,
        n.updated_at AS updatedAt,
        u.full_name AS author
      FROM notices n
      LEFT JOIN users u ON u.id = n.created_by
      ORDER BY n.created_at DESC, n.id DESC
    `).all();

    res.json({ notices });
  } catch (error) {
    console.error("Notice loading error:", error);
    res.status(500).json({ message: "Notice load failed." });
  }
});



cron.schedule("0 8 1 * *", async () => {
  console.log("Starting monthly attendance reports...");

  const now = new Date();

  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const reportYear =
    currentMonth === 0 ? currentYear - 1 : currentYear;

  const reportMonth =
    currentMonth === 0 ? 12 : currentMonth;

  try {
    await sendMonthlyAttendanceReports(
      reportYear,
      reportMonth
    );
  } catch (error) {
    console.error("Monthly report error:", error);
  }
}, {
  timezone: "Asia/Dhaka"
});

console.log("Monthly attendance email scheduler is ready.");


app.get(
  "/api/test-monthly-report",
  requireLogin,
  requireRole("admin"),
  async (req, res) => {
    try {
      const latest = db.prepare(`
        SELECT u.id, u.full_name, u.student_class, u.roll_number,
       u.parent_email,
       MAX(a.attendance_date) AS latest_date
        FROM users u
        JOIN attendance a ON a.student_id = u.id
        WHERE u.role = 'student'
         AND u.parent_email IS NOT NULL
         AND u.parent_email != ''
        GROUP BY u.id
        ORDER BY latest_date DESC
        LIMIT 1
      `).get();

      if (!latest) {
        return res.status(404).json({
          success: false,
          message: "No student attendance records found."
        });
      }
      if (!latest.parent_email) {
  return res.status(400).json({
    success: false,
    message: "This student's Parent Gmail is missing."
  });
}
      const year = Number(latest.latest_date.slice(0, 4));
      const month = Number(latest.latest_date.slice(5, 7));

      const monthStart =
        `${year}-${String(month).padStart(2, "0")}-01`;

      const monthEnd = new Date(
        Date.UTC(year, month, 1)
      ).toISOString().slice(0, 10);

      const summary = db.prepare(`
        SELECT
          COUNT(DISTINCT attendance_date) AS total_days,
          SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present_days,
          SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent_days,
          SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) AS late_days
        FROM attendance
        WHERE student_id = ?
          AND attendance_date >= ?
          AND attendance_date < ?
      `).get(latest.id, monthStart, monthEnd);

      const total = summary.total_days || 0;
      const present = summary.present_days || 0;
      const absent = summary.absent_days || 0;
      const late = summary.late_days || 0;

      const percentage = total
        ? ((present + late) / total * 100).toFixed(2)
        : "0.00";

      const monthName = new Date(
        Date.UTC(year, month - 1, 1)
      ).toLocaleString("en-US", {
        month: "long",
        timeZone: "UTC"
      });

      const message = `
TEST MONTHLY ATTENDANCE REPORT

Student: ${latest.full_name}
Class: ${latest.student_class || "Not provided"}
Roll: ${latest.roll_number || "Not provided"}

Month: ${monthName} ${year}

Total School Days: ${total}
Present: ${present}
Absent: ${absent}
Late: ${late}

Attendance Percentage: ${percentage}%

This is a test report from Saint Rita's High School Portal.
      `.trim();

      const success = await sendParentEmail(
        latest.parent_email,
        `TEST Monthly Attendance Report - ${monthName} ${year}`,
        message
      );

      return res.json({
        success,
        message: success
          ? "Test monthly report sent to Admin Gmail."
          : "Test monthly report could not be sent."
      });

    } catch (error) {
      return handleError(res, error, "Monthly report test error");
    }
  }
);

// API 404 Handler
app.use("/api", (req, res) => {
  res.status(404).json({ message: "API route not found." });
});


// RESET PASSWORD PAGE
app.get("/reset-password", (req, res) => {
  res.sendFile(
    path.join(__dirname, "public", "index.html")
  );
});

// ==================================================
// START SERVER
// ==================================================

app.listen(PORT, () => {
  console.log(
    `Saint Rita's Portal is running at http://localhost:${PORT}`
  );
});
