// CR-01 migration: add the new tables and columns to an existing database.db, keeping all data.
// Run once: node scripts/migrate-cr01.js
// New columns start empty (no job role, no expiry). HR then fills them in on the new pages (report section 14).
// Back up database.db before running.

const fs = require('node:fs');
const { DB_PATH, openDatabase } = require('../lib/db');

if (!fs.existsSync(DB_PATH)) {
  console.error('找不到資料庫檔 database.db：' + DB_PATH);
  process.exit(1);
}

const db = openDatabase(DB_PATH);
const columns = (table) => db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name);

if (tables.includes('job_roles')) {
  console.log('這個資料庫已經是 CR-01 版本，不需要轉換。');
  process.exit(0);
}

db.exec('BEGIN');
try {
  db.exec(`
    CREATE TABLE job_roles (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      name       TEXT    NOT NULL UNIQUE,
      is_active  INTEGER NOT NULL DEFAULT 1,
      created_at TEXT    NOT NULL
    );
    CREATE TABLE role_required_courses (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      job_role_id INTEGER NOT NULL REFERENCES job_roles(id),
      course_id   INTEGER NOT NULL REFERENCES courses(id),
      UNIQUE (job_role_id, course_id)
    );
    CREATE TABLE legacy_completions (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id  INTEGER NOT NULL REFERENCES employees(id),
      course_id    INTEGER NOT NULL REFERENCES courses(id),
      completed_on TEXT    NOT NULL,
      evidence     TEXT    NOT NULL,
      created_by   INTEGER NOT NULL REFERENCES employees(id),
      created_at   TEXT    NOT NULL,
      UNIQUE (employee_id, course_id, completed_on)
    );
  `);
  if (!columns('employees').includes('job_role_id')) {
    db.exec('ALTER TABLE employees ADD COLUMN job_role_id INTEGER REFERENCES job_roles(id)');
  }
  if (!columns('courses').includes('valid_months')) db.exec('ALTER TABLE courses ADD COLUMN valid_months INTEGER');
  if (!columns('courses').includes('renews_course_id')) {
    db.exec('ALTER TABLE courses ADD COLUMN renews_course_id INTEGER REFERENCES courses(id)');
  }
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}
db.close();
console.log('已完成 CR-01 資料庫轉換。請到「職務」頁建立職務、到「員工」頁設定職務、到「課程」頁填寫有效月數。');
