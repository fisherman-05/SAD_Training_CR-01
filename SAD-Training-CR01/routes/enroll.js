// FR-ENR: open sessions, self sign-up and cancel, my records

const { getDb, transaction, today } = require('../lib/db');
const { UserError } = require('../lib/http');
const { fail, toId } = require('../lib/validate');
const { isEnrollable, enroll, employeeRecords, courseMap, requiredCourseIds, isRequiredCourse, requiredStatus, reservedSeats } = require('../lib/rules');

// FR-ENR-01: sessions open for sign-up, earliest first
function openSessions({ user }) {
  const rows = getDb().prepare(`
    SELECT s.id, s.session_date, s.start_time, s.end_time, s.location, s.instructor, s.capacity,
           s.course_id, c.name AS course_name, c.category, c.hours,
           (SELECT COUNT(*) FROM enrollments e WHERE e.session_id = s.id) AS enrolled,
           (SELECT e.id FROM enrollments e WHERE e.session_id = s.id AND e.employee_id = ?) AS my_enrollment_id
      FROM sessions s JOIN courses c ON c.id = s.course_id
     WHERE s.status = '開放報名' AND s.session_date > ?
     ORDER BY s.session_date, s.start_time
  `).all(user.id, today());
  // CR-01, FR-11: mark sessions of courses the user's job role requires; BR-10: seats held for required people
  const db = getDb();
  const me = db.prepare('SELECT job_role_id FROM employees WHERE id = ?').get(user.id);
  const courses = courseMap(db);
  const ids = requiredCourseIds(db, me.job_role_id);
  for (const r of rows) {
    r.is_required = isRequiredCourse(courses, ids, r.course_id);
    r.reserved = reservedSeats(db, r);
  }
  return { rows };
}

// FR-ENR-02: sign up myself
function signUp({ body, user }) {
  return transaction((db) => {
    const s = enroll(db, toId(body.session_id), user.id, user.id);
    const course = db.prepare('SELECT name FROM courses WHERE id = ?').get(s.course_id);
    return { message: `報名完成：${course.name}（${s.session_date}）` };
  });
}

// FR-ENR-03: cancel my own sign-up while the session is still open
function cancel({ params, user }) {
  return transaction((db) => {
    const id = toId(params.id);
    const e = id && db.prepare(`
      SELECT e.id, s.status, s.session_date
        FROM enrollments e JOIN sessions s ON s.id = e.session_id
       WHERE e.id = ? AND e.employee_id = ?
    `).get(id, user.id);
    if (!e) throw new UserError('找不到這筆報名', 404);
    if (!isEnrollable(e)) fail('已截止報名，無法取消，請洽人資');
    db.prepare('DELETE FROM enrollments WHERE id = ?').run(id);
    return { message: '已取消報名' };
  });
}

// FR-ENR-04, CR-01 FR-14: plus required courses and their status
function myRecords({ user }) {
  const db = getDb();
  const me = db.prepare(`
    SELECT p.id, p.job_role_id, r.name AS job_role FROM employees p LEFT JOIN job_roles r ON r.id = p.job_role_id
     WHERE p.id = ?`).get(user.id);
  return { ...employeeRecords(db, user.id), job_role: me.job_role, required: requiredStatus(db, me) };
}

module.exports = [
  { method: 'GET', path: '/api/open-sessions', access: 'login', handler: openSessions },
  { method: 'POST', path: '/api/my/enrollments', access: 'login', handler: signUp },
  { method: 'DELETE', path: '/api/my/enrollments/:id', access: 'login', handler: cancel },
  { method: 'GET', path: '/api/my/records', access: 'login', handler: myRecords },
];
