-- Employee training record system: schema (7 tables, CR-01 adds job_roles, role_required_courses, legacy_completions)

-- CR-01: job roles used to decide which courses an employee must complete
CREATE TABLE job_roles (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT    NOT NULL UNIQUE,
    is_active  INTEGER NOT NULL DEFAULT 1,
    created_at TEXT    NOT NULL
);

CREATE TABLE employees (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    emp_no        TEXT    NOT NULL UNIQUE,      -- login ID
    password_hash TEXT    NOT NULL,
    name          TEXT    NOT NULL,
    department    TEXT    NOT NULL,
    job_title     TEXT    NOT NULL,
    hire_date     TEXT    NOT NULL,
    role          INTEGER NOT NULL DEFAULT 1,   -- 0 HR, 1 employee
    is_active     INTEGER NOT NULL DEFAULT 1,
    created_at    TEXT    NOT NULL,
    job_role_id   INTEGER REFERENCES job_roles(id)   -- CR-01: NULL means not tracked
);

CREATE TABLE courses (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    course_no   TEXT    NOT NULL UNIQUE,
    name        TEXT    NOT NULL,
    category    TEXT    NOT NULL,               -- 法規 / 客戶要求 / 內部
    hours       REAL    NOT NULL,
    description TEXT,
    is_active   INTEGER NOT NULL DEFAULT 1,
    valid_months     INTEGER,                         -- CR-01: 1-120, NULL means no expiry
    renews_course_id INTEGER REFERENCES courses(id)   -- CR-01: refresher course for this course
);

CREATE TABLE sessions (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id    INTEGER NOT NULL REFERENCES courses(id),
    session_date TEXT    NOT NULL,
    start_time   TEXT    NOT NULL,
    end_time     TEXT    NOT NULL,
    location     TEXT    NOT NULL,
    instructor   TEXT    NOT NULL,
    capacity     INTEGER NOT NULL,
    status       TEXT    NOT NULL DEFAULT '開放報名',  -- 開放報名 / 截止報名 / 已取消
    created_by   INTEGER NOT NULL REFERENCES employees(id),
    created_at   TEXT    NOT NULL,
    updated_at   TEXT
);

CREATE TABLE enrollments (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id  INTEGER NOT NULL REFERENCES sessions(id),
    employee_id INTEGER NOT NULL REFERENCES employees(id),
    status      TEXT    NOT NULL DEFAULT '已報名',     -- 已報名 / 已完成 / 未完成
    enrolled_at TEXT    NOT NULL,
    enrolled_by INTEGER NOT NULL REFERENCES employees(id),
    note        TEXT,
    result_by   INTEGER REFERENCES employees(id),     -- NULL until result is recorded
    result_at   TEXT,
    UNIQUE (session_id, employee_id)
);

-- CR-01: courses each job role must complete
CREATE TABLE role_required_courses (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    job_role_id INTEGER NOT NULL REFERENCES job_roles(id),
    course_id   INTEGER NOT NULL REFERENCES courses(id),
    UNIQUE (job_role_id, course_id)
);

-- CR-01: completions before go-live (2026-07-01), entered by HR from paper records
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
