// Values derived from dates and stored status (spec 5.4), and the enrollment check (spec 7.1).
// None of these values are stored in the database.

const { today, now } = require('./db');
const { UserError } = require('./http');
const { fail } = require('./validate');

// Status shown on screen: 已取消 / 已結束 / 今日上課 / stored status
function displayStatus(session, day = today()) {
  if (session.status === '已取消') return '已取消';
  if (session.session_date < day) return '已結束';
  if (session.session_date === day) return '今日上課';
  return session.status;
}

// Open for sign-up: status is 開放報名 and the class date is after today
function isEnrollable(session, day = today()) {
  return session.status === '開放報名' && session.session_date > day;
}

function getSession(db, id) {
  const s = id && db.prepare(`
    SELECT s.*, c.course_no, c.name AS course_name, c.category, c.hours
      FROM sessions s JOIN courses c ON c.id = s.course_id
     WHERE s.id = ?
  `).get(id);
  if (!s) throw new UserError('找不到這個梯次', 404);
  return s;
}

function enrolledCount(db, sessionId) {
  return db.prepare('SELECT COUNT(*) AS n FROM enrollments WHERE session_id = ?').get(sessionId).n;
}

// Enroll one employee. Checks follow spec 7.1 in order; steps 1-2 are done by the caller.
function enroll(db, sessionId, employeeId, byId) {
  const day = today();

  // Step 3: session exists
  const s = sessionId && db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId);
  if (!s) fail('找不到這個梯次');

  // Step 4: open for sign-up
  if (!isEnrollable(s, day)) fail('這個梯次目前不開放報名');

  // Step 5: not enrolled in this session
  const dup = db.prepare('SELECT 1 FROM enrollments WHERE session_id = ? AND employee_id = ?')
    .get(sessionId, employeeId);
  if (dup) fail('已經報名過這個梯次');

  // Step 6: not enrolled in another upcoming session of the same course
  const other = db.prepare(`
    SELECT s.session_date
      FROM enrollments e JOIN sessions s ON s.id = e.session_id
     WHERE e.employee_id = ? AND s.course_id = ? AND s.id <> ?
       AND s.status IN ('開放報名', '截止報名') AND s.session_date > ?
  `).get(employeeId, s.course_id, sessionId, day);
  if (other) fail(`已報名這門課 ${other.session_date} 的梯次，請先取消再報名`);

  // Step 7: not full
  if (enrolledCount(db, sessionId) >= s.capacity) fail('這個梯次已額滿');

  // Step 8 (CR-01, BR-10): remaining seats held for required people; voluntary sign-ups are refused
  if (reservedSeats(db, s, day) > 0 && !isRequiredEmployee(db, s.course_id, employeeId)) {
    fail('剩餘名額已保留給應受訓人員');
  }

  db.prepare(`
    INSERT INTO enrollments (session_id, employee_id, status, enrolled_at, enrolled_by)
    VALUES (?, ?, '已報名', ?, ?)
  `).run(sessionId, employeeId, now(), byId);
  return s;
}

// ---------- CR-01: required training and expiry (all derived, nothing stored) ----------

const GO_LIVE = '2026-07-01';
const STATUS = { NEVER: '從未完成', VALID: '有效', SOON: '即將到期', EXPIRED: '已過期' };
const SOON_DAYS = 30;

// 'YYYY-MM-DD' plus n months; the day is clamped to the last day of the month (08-31 + 1 -> 09-30)
function addMonths(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  const first = new Date(y, m - 1 + n, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const t = new Date(first.getFullYear(), first.getMonth(), Math.min(d, last));
  const p = (x) => String(x).padStart(2, '0');
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`;
}

// Whole days from a to b (both 'YYYY-MM-DD')
function daysBetween(a, b) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}

// BR-06: a refresher course counts as its target course
function courseMap(db) {
  const map = new Map();
  for (const c of db.prepare('SELECT id, course_no, name, valid_months, renews_course_id FROM courses').all()) map.set(c.id, c);
  return map;
}
function targetOf(courses, courseId) {
  const c = courses.get(courseId);
  return c && c.renews_course_id ? c.renews_course_id : courseId;
}

// BR-07: latest completion per (employee, target course), from finished sessions and legacy entries
function latestCompletions(db, courses, employeeId = null) {
  const where = employeeId ? 'AND e.employee_id = ?' : '';
  const args = employeeId ? [employeeId] : [];
  const rows = [
    ...db.prepare(`
      SELECT e.employee_id, s.course_id, s.session_date AS done_on
        FROM enrollments e JOIN sessions s ON s.id = e.session_id
       WHERE e.status = '已完成' ${where}`).all(...args),
    ...db.prepare(`
      SELECT employee_id, course_id, completed_on AS done_on
        FROM legacy_completions e WHERE 1 = 1 ${where}`).all(...args),
  ];
  const latest = new Map(); // `${employee}:${target course}` -> date
  for (const r of rows) {
    const key = `${r.employee_id}:${targetOf(courses, r.course_id)}`;
    if (!latest.has(key) || latest.get(key) < r.done_on) latest.set(key, r.done_on);
  }
  return latest;
}

// BR-08, BR-09: status of one target course given its latest completion date
function trainingStatus(course, lastDone, day, soonDays = SOON_DAYS) {
  if (!lastDone) return { status: STATUS.NEVER, last_done: null, expires_on: null, days_left: null };
  if (!course.valid_months) return { status: STATUS.VALID, last_done: lastDone, expires_on: null, days_left: null };
  const expires = addMonths(lastDone, course.valid_months);
  const left = daysBetween(day, expires);
  const status = left < 0 ? STATUS.EXPIRED : left <= soonDays ? STATUS.SOON : STATUS.VALID;
  return { status, last_done: lastDone, expires_on: expires, days_left: left };
}

// Course ids required by one job role
function requiredCourseIds(db, jobRoleId) {
  if (!jobRoleId) return [];
  return db.prepare('SELECT course_id FROM role_required_courses WHERE job_role_id = ?').all(jobRoleId).map((r) => r.course_id);
}

// BR-11: a course is required if it, or the course it refreshes, is required by the employee's role
function isRequiredCourse(courses, requiredIds, courseId) {
  return requiredIds.includes(courseId) || requiredIds.includes(targetOf(courses, courseId));
}

// Upcoming (today or later, not cancelled) sessions an employee is signed up for, by target course
function upcomingSignups(db, courses, day) {
  const map = new Map(); // `${employee}:${target}` -> earliest date
  const rows = db.prepare(`
    SELECT e.employee_id, s.course_id, s.session_date
      FROM enrollments e JOIN sessions s ON s.id = e.session_id
     WHERE e.status = '已報名' AND s.status <> '已取消' AND s.session_date >= ?`).all(day);
  for (const r of rows) {
    const key = `${r.employee_id}:${targetOf(courses, r.course_id)}`;
    if (!map.has(key) || map.get(key) > r.session_date) map.set(key, r.session_date);
  }
  return map;
}

// Required courses of one employee with their status (UI-03, UI-06)
function requiredStatus(db, employee, day = today()) {
  const courses = courseMap(db);
  const ids = requiredCourseIds(db, employee.job_role_id);
  const latest = latestCompletions(db, courses, employee.id);
  const signups = upcomingSignups(db, courses, day);
  return ids.map((cid) => {
    const c = courses.get(cid);
    return { course_id: cid, course_no: c.course_no, course_name: c.name,
      ...trainingStatus(c, latest.get(`${employee.id}:${cid}`), day),
      signed_up_on: signups.get(`${employee.id}:${cid}`) || null };
  }).sort((a, b) => a.course_no.localeCompare(b.course_no));
}

// FR-28, FR-29: gap list (never + expired) or expiring-soon list; BR-10 active employees with a role only
function gapList(db, { view = 'gap', days = SOON_DAYS, department = '', jobRoleId = null, courseId = null } = {}) {
  const day = today();
  const courses = courseMap(db);
  const latest = latestCompletions(db, courses);
  const signups = upcomingSignups(db, courses, day);
  const rows = db.prepare(`
    SELECT p.id AS employee_id, p.emp_no, p.name, p.department, r.name AS job_role, rc.course_id
      FROM employees p
      JOIN job_roles r ON r.id = p.job_role_id
      JOIN role_required_courses rc ON rc.job_role_id = p.job_role_id
     WHERE p.is_active = 1
       AND (? = '' OR p.department = ?)
       AND (? IS NULL OR p.job_role_id = ?)
       AND (? IS NULL OR rc.course_id = ?)
  `).all(department, department, jobRoleId, jobRoleId, courseId, courseId);
  const out = [];
  for (const r of rows) {
    const c = courses.get(r.course_id);
    const st = trainingStatus(c, latest.get(`${r.employee_id}:${r.course_id}`), day, days);
    const keep = view === 'soon' ? st.status === STATUS.SOON : (st.status === STATUS.NEVER || st.status === STATUS.EXPIRED);
    if (!keep) continue;
    out.push({ ...r, course_no: c.course_no, course_name: c.name, ...st,
      signed_up_on: signups.get(`${r.employee_id}:${r.course_id}`) || null });
  }
  out.sort((a, b) => a.emp_no.localeCompare(b.emp_no) || a.course_no.localeCompare(b.course_no));
  return out;
}

// Is this course required by the employee's current job role?
function isRequiredEmployee(db, courseId, employeeId) {
  const p = db.prepare('SELECT job_role_id FROM employees WHERE id = ?').get(employeeId);
  return Boolean(p) && isRequiredCourse(courseMap(db), requiredCourseIds(db, p.job_role_id), courseId);
}

// Required people not signed up: role requires the course, not currently valid
// (never / expired / expiring within 30 days), and not signed up for any upcoming session of the course
function missingRequired(db, courseId, day = today()) {
  const courses = courseMap(db);
  const target = targetOf(courses, courseId);
  const latest = latestCompletions(db, courses);
  const upcoming = new Set(db.prepare(`
    SELECT e.employee_id, s.course_id FROM enrollments e JOIN sessions s ON s.id = e.session_id
     WHERE s.status <> '已取消' AND s.session_date >= ?`).all(day)
    .filter((r) => targetOf(courses, r.course_id) === target).map((r) => r.employee_id));
  return db.prepare(`
    SELECT p.id, p.emp_no, p.name
      FROM employees p JOIN role_required_courses rc ON rc.job_role_id = p.job_role_id
     WHERE p.is_active = 1 AND rc.course_id = ?
     ORDER BY p.emp_no`).all(target)
    .filter((p) => !upcoming.has(p.id))
    .filter((p) => trainingStatus(courses.get(target), latest.get(`${p.id}:${target}`), day).status !== STATUS.VALID);
}

// BR-10: when the missing required people would fill every remaining seat, all remaining seats are held
// for them. Returns the number of held seats (0 = none). Derived, not stored.
function reservedSeats(db, session, day = today()) {
  const left = session.capacity - enrolledCount(db, session.id);
  return left > 0 && missingRequired(db, session.course_id, day).length >= left ? left : 0;
}

// One person's records, newest class first, plus total completed hours.
// CR-01: completed rows also carry their expiry date; the latest completion of a course carries its status.
function employeeRecords(db, employeeId) {
  const day = today();
  const courses = courseMap(db);
  const latest = latestCompletions(db, courses, employeeId);
  const rows = db.prepare(`
    SELECT e.id, e.status AS result, e.note,
           s.session_date, s.status, s.course_id, c.course_no, c.name AS course_name, c.category, c.hours
      FROM enrollments e
      JOIN sessions s ON s.id = e.session_id
      JOIN courses c ON c.id = s.course_id
     WHERE e.employee_id = ?
     ORDER BY s.session_date DESC, s.start_time DESC
  `).all(employeeId).map((r) => {
    const row = { ...r, display_status: displayStatus(r, day), expires_on: null, expiry_status: null };
    if (r.result === '已完成') {
      const target = courses.get(targetOf(courses, r.course_id));
      if (target.valid_months) row.expires_on = addMonths(r.session_date, target.valid_months);
      if (latest.get(`${employeeId}:${target.id}`) === r.session_date) {
        row.expiry_status = trainingStatus(target, r.session_date, day).status;
      }
    }
    return row;
  });
  // Legacy entries are only used to judge qualification; they are not counted in total hours
  const totalHours = rows
    .filter((r) => r.result === '已完成')
    .reduce((sum, r) => sum + r.hours, 0);
  return { rows, total_hours: totalHours };
}

module.exports = {
  displayStatus, isEnrollable, getSession, enrolledCount, enroll, employeeRecords,
  GO_LIVE, STATUS, SOON_DAYS, addMonths, courseMap, targetOf, requiredCourseIds, isRequiredCourse,
  latestCompletions, trainingStatus, requiredStatus, gapList,
  missingRequired, reservedSeats,
};
