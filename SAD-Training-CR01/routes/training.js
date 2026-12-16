// CR-01: job roles and required courses (FR-26, FR-27), gap and expiry lists (FR-28, FR-29),
// CSV export (FR-30) and legacy completions (FR-32). HR only.

const { getDb, transaction, now, today } = require('../lib/db');
const { UserError } = require('../lib/http');
const { text, fail, toId, isDate, isUniqueError } = require('../lib/validate');
const { GO_LIVE, SOON_DAYS, gapList } = require('../lib/rules');

// ---------- job roles (FR-26, FR-27) ----------

function listJobRoles() {
  const db = getDb();
  const rows = db.prepare(`
    SELECT r.id, r.name, r.is_active,
           (SELECT COUNT(*) FROM employees p WHERE p.job_role_id = r.id AND p.is_active = 1) AS active_count
      FROM job_roles r ORDER BY r.id
  `).all();
  const req = db.prepare(`
    SELECT rc.course_id, c.course_no, c.name FROM role_required_courses rc JOIN courses c ON c.id = rc.course_id
     WHERE rc.job_role_id = ? ORDER BY c.course_no`);
  for (const r of rows) r.courses = req.all(r.id);
  const courses = db.prepare('SELECT id, course_no, name, is_active, renews_course_id FROM courses ORDER BY course_no').all();
  return { rows, courses };
}

// BR-01, BR-03
function checkJobRole(db, body, id = null) {
  const name = text(body.name);
  if (!name) fail('請輸入職務名稱');
  if (name.length > 20) fail('職務名稱不可超過 20 字');
  const ids = [...new Set((Array.isArray(body.course_ids) ? body.course_ids : []).map(toId))];
  if (ids.some((x) => !x)) fail('應受訓課程不正確');
  const keep = id
    ? db.prepare('SELECT course_id FROM role_required_courses WHERE job_role_id = ?').all(id).map((r) => r.course_id)
    : [];
  for (const cid of ids) {
    const c = db.prepare('SELECT is_active, renews_course_id FROM courses WHERE id = ?').get(cid);
    if (!c) fail('應受訓課程不正確');
    // Roles list initial courses only; refreshers count automatically (BR-06)
    if (c.renews_course_id) fail('應受訓課程只能選初訓課程，複訓課程會自動算入');
    // Already-set courses may stay even if the course was stopped later
    if (c.is_active !== 1 && !keep.includes(cid)) fail('只能選擇啟用中的課程');
  }
  return { name, ids };
}

function saveCourses(db, roleId, ids) {
  db.prepare('DELETE FROM role_required_courses WHERE job_role_id = ?').run(roleId);
  const ins = db.prepare('INSERT INTO role_required_courses (job_role_id, course_id) VALUES (?, ?)');
  for (const cid of ids) ins.run(roleId, cid);
}

function createJobRole({ body }) {
  return transaction((db) => {
    const v = checkJobRole(db, body);
    let id;
    try {
      id = Number(db.prepare('INSERT INTO job_roles (name, is_active, created_at) VALUES (?, 1, ?)').run(v.name, now()).lastInsertRowid);
    } catch (err) {
      if (isUniqueError(err)) fail('職務名稱已存在');
      throw err;
    }
    saveCourses(db, id, v.ids);
    return { message: '已儲存職務' };
  });
}

function updateJobRole({ params, body }) {
  return transaction((db) => {
    const id = toId(params.id);
    if (!id || !db.prepare('SELECT 1 FROM job_roles WHERE id = ?').get(id)) throw new UserError('找不到這個職務', 404);
    const v = checkJobRole(db, body, id);
    try {
      db.prepare('UPDATE job_roles SET name = ? WHERE id = ?').run(v.name, id);
    } catch (err) {
      if (isUniqueError(err)) fail('職務名稱已存在');
      throw err;
    }
    saveCourses(db, id, v.ids);
    return { message: '已儲存職務' };
  });
}

// BR-02: a role still used by active employees cannot be stopped
function setJobRoleActive({ params, body }) {
  const db = getDb();
  const id = toId(params.id);
  const role = id && db.prepare('SELECT name FROM job_roles WHERE id = ?').get(id);
  if (!role) throw new UserError('找不到這個職務', 404);
  const active = body.is_active ? 1 : 0;
  if (!active) {
    const n = db.prepare('SELECT COUNT(*) AS n FROM employees WHERE job_role_id = ? AND is_active = 1').get(id).n;
    if (n > 0) fail(`此職務仍有 ${n} 位在職員工，請先改派後再停用`);
  }
  db.prepare('UPDATE job_roles SET is_active = ? WHERE id = ?').run(active, id);
  return { message: `已${active ? '啟用' : '停用'}職務 ${role.name}` };
}

// ---------- gap and expiry lists (FR-28 to FR-30) ----------

// BR-14 and the filters shared by the list and the CSV export
function gapQuery(query) {
  const view = text(query.get('view')) === 'soon' ? 'soon' : 'gap';
  let days = SOON_DAYS;
  if (view === 'soon') {
    const raw = text(query.get('days'));
    days = raw === '' ? SOON_DAYS : Number(raw);
    if (!Number.isInteger(days) || days < 1 || days > 365) fail('天數須為 1 到 365 的整數');
  }
  return {
    view, days,
    department: text(query.get('department')),
    jobRoleId: toId(query.get('job_role_id')),
    courseId: toId(query.get('course_id')),
  };
}

function gapOptions(db) {
  return {
    departments: db.prepare('SELECT DISTINCT department FROM employees WHERE is_active = 1 ORDER BY department').all().map((r) => r.department),
    job_roles: db.prepare('SELECT id, name FROM job_roles ORDER BY id').all(),
    courses: db.prepare(`
      SELECT DISTINCT c.id, c.course_no, c.name FROM courses c JOIN role_required_courses rc ON rc.course_id = c.id
       ORDER BY c.course_no`).all(),
  };
}

function gaps({ query }) {
  const db = getDb();
  const q = gapQuery(query);
  return { rows: gapList(db, q), view: q.view, days: q.days, today: today(), options: gapOptions(db) };
}

function remainText(r) {
  if (r.days_left === null) return '';
  return r.days_left < 0 ? `已逾 ${-r.days_left} 天` : `${r.days_left} 天`;
}

function csvCell(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// FR-30, NFR-18: UTF-8 with BOM so Excel shows Chinese correctly
function gapsCsv({ query }) {
  const db = getDb();
  const q = gapQuery(query);
  const head = ['部門', '員工編號', '姓名', '職務', '課程編號', '課程名稱', '狀態', '最近完成日', '到期日', '剩餘天數', '已報名梯次'];
  const lines = [head, ...gapList(db, q).map((r) => [
    r.department, r.emp_no, r.name, r.job_role, r.course_no, r.course_name, r.status,
    r.last_done, r.expires_on, remainText(r), r.signed_up_on,
  ])].map((row) => row.map(csvCell).join(','));
  const title = q.view === 'soon' ? '即將到期名單' : '缺訓與過期名單';
  const file = `${title}_${q.department || '全廠'}_${today().replace(/-/g, '')}.csv`;
  return {
    raw: {
      body: '﻿' + lines.join('\r\n') + '\r\n',
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="export.csv"; filename*=UTF-8''${encodeURIComponent(file)}`,
      },
    },
  };
}

// ---------- legacy completions (FR-32) ----------

function listLegacy() {
  const db = getDb();
  const rows = db.prepare(`
    SELECT l.id, l.completed_on, l.evidence, l.created_at,
           p.emp_no, p.name, c.course_no, c.name AS course_name, b.name AS created_by_name
      FROM legacy_completions l
      JOIN employees p ON p.id = l.employee_id
      JOIN courses c ON c.id = l.course_id
      JOIN employees b ON b.id = l.created_by
     ORDER BY l.created_at DESC, l.id DESC
  `).all();
  const employees = db.prepare('SELECT id, emp_no, name, department FROM employees WHERE is_active = 1 ORDER BY emp_no').all();
  const courses = db.prepare('SELECT id, course_no, name FROM courses ORDER BY course_no').all();
  return { rows, employees, courses, go_live: GO_LIVE };
}

// BR-13
function createLegacy({ body, user }) {
  const db = getDb();
  const employeeId = toId(body.employee_id);
  if (!employeeId || !db.prepare('SELECT 1 FROM employees WHERE id = ?').get(employeeId)) fail('請選擇員工');
  const courseId = toId(body.course_id);
  if (!courseId || !db.prepare('SELECT 1 FROM courses WHERE id = ?').get(courseId)) fail('請選擇課程');
  const date = text(body.completed_on);
  if (!isDate(date)) fail('請輸入正確的完成日期');
  if (date >= GO_LIVE) fail(`完成日期須早於 ${GO_LIVE}`);
  const evidence = text(body.evidence);
  if (!evidence) fail('請輸入依據說明');
  if (evidence.length > 100) fail('依據說明不可超過 100 字');
  try {
    db.prepare(`
      INSERT INTO legacy_completions (employee_id, course_id, completed_on, evidence, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(employeeId, courseId, date, evidence, user.id, now());
  } catch (err) {
    if (isUniqueError(err)) fail('已有相同的補登紀錄');
    throw err;
  }
  return { message: '已儲存補登紀錄' };
}

module.exports = [
  { method: 'GET', path: '/api/job-roles', access: 'hr', handler: listJobRoles },
  { method: 'POST', path: '/api/job-roles', access: 'hr', handler: createJobRole },
  { method: 'PUT', path: '/api/job-roles/:id', access: 'hr', handler: updateJobRole },
  { method: 'PUT', path: '/api/job-roles/:id/active', access: 'hr', handler: setJobRoleActive },
  { method: 'GET', path: '/api/gaps', access: 'hr', handler: gaps },
  { method: 'GET', path: '/api/gaps/csv', access: 'hr', handler: gapsCsv },
  { method: 'GET', path: '/api/legacy', access: 'hr', handler: listLegacy },
  { method: 'POST', path: '/api/legacy', access: 'hr', handler: createLegacy },
];
