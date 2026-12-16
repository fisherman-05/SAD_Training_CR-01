// Shared helpers for every page: API calls, menu, messages.

// Call the server API. Returns the JSON data, or throws Error with the message to show.
async function api(method, url, body) {
  const options = { method, headers: {} };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.startsWith('/api/login')) {
    location.href = 'login.html';
    throw new Error(data.error || '請先登入');
  }
  if (!res.ok) throw new Error(data.error || '系統發生錯誤');
  return data;
}

// Escape text before putting it into HTML
function esc(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Show a message in the #msg box. type: 'ok' or 'error'
function showMessage(text, type = 'ok') {
  const box = document.getElementById('msg');
  if (!box) return alert(text);
  box.textContent = text;
  box.className = 'msg ' + type;
  box.hidden = !text;
}

function clearMessage() {
  showMessage('');
}

// Keep a message for the next page (used after a redirect)
function setFlash(text) {
  sessionStorage.setItem('flash', text);
}

function showFlash() {
  const text = sessionStorage.getItem('flash');
  if (text) {
    sessionStorage.removeItem('flash');
    showMessage(text, 'ok');
  }
}

const MENU = [
  { href: 'index.html', label: '可報名課程' },
  { href: 'my-records.html', label: '我的訓練紀錄' },
  { href: 'sessions.html', label: '梯次管理', hr: true },
  { href: 'records.html', label: '訓練紀錄查詢', hr: true },
  { href: 'courses.html', label: '課程', hr: true },
  { href: 'employees.html', label: '員工', hr: true },
  // CR-01
  { href: 'job-roles.html', label: '職務', hr: true },
  { href: 'gaps.html', label: '缺訓與到期', hr: true },
  { href: 'legacy.html', label: '歷史紀錄補登', hr: true },
];

function renderMenu(user) {
  const current = location.pathname.split('/').pop() || 'index.html';
  const links = MENU
    .filter((m) => !m.hr || user.role === 0)
    .map((m) => `<a href="${m.href}"${m.href === current ? ' class="active"' : ''}>${m.label}</a>`)
    .join('');
  document.getElementById('nav').innerHTML = `
    <div class="brand">員工教育訓練紀錄系統</div>
    <nav>${links}</nav>
    <div class="who">${esc(user.name)}（${user.role === 0 ? '人資' : '員工'}）
      <a href="#" id="logout">登出</a></div>`;
  document.getElementById('logout').addEventListener('click', async (e) => {
    e.preventDefault();
    await api('POST', '/api/logout');
    location.href = 'login.html';
  });
}

// Call at the top of every page except login. Redirects if not allowed.
async function initPage({ hrOnly = false } = {}) {
  const { user } = await api('GET', '/api/me');
  if (hrOnly && user.role !== 0) {
    location.href = 'index.html';
    throw new Error('只有人資可以使用這個頁面');
  }
  renderMenu(user);
  showFlash();
  return user;
}

// Build <option> tags. items: [{ value, label }]
function optionTags(items, selected, placeholder) {
  const head = placeholder !== undefined ? `<option value="">${esc(placeholder)}</option>` : '';
  return head + items
    .map((i) => `<option value="${esc(i.value)}"${String(i.value) === String(selected) ? ' selected' : ''}>${esc(i.label)}</option>`)
    .join('');
}

// 'YYYY-MM-DD HH:MM:SS' -> 'YYYY-MM-DD HH:MM'
function shortTime(t) {
  return t ? t.slice(0, 16) : '';
}

const BADGE_CLASS = {
  開放報名: 'open', 截止報名: 'closed', 今日上課: 'today', 已結束: 'ended', 已取消: 'cancelled',
  已完成: 'done', 未完成: 'fail', 已報名: 'pending',
  // CR-01
  應受訓: 'req', 自願: 'vol', 從未完成: 'never', 已過期: 'expired', 即將到期: 'soon', 有效: 'valid',
};

// Colored label for a session status or a result
function badge(value) {
  return `<span class="badge ${BADGE_CLASS[value] || ''}">${esc(value)}</span>`;
}

// 3 -> '3', 1.5 -> '1.5'
function hoursText(h) {
  return String(Number(h));
}

// CR-01: 'N 天' / '已逾 N 天' / '' for days until expiry
function daysLeftText(n) {
  if (n === null || n === undefined) return '';
  return n < 0 ? `已逾 ${-n} 天` : `${n} 天`;
}

// CR-01: expiry date with the status of the latest completion
function expiryCell(r) {
  if (!r.expires_on) return r.result === '已完成' ? '<span class="muted">無期限</span>' : '';
  return esc(r.expires_on) + (r.expiry_status ? ' ' + badge(r.expiry_status) : '');
}

// CR-01: one line per required course, e.g. 'TR-101 已過期（到期 2026-12-10）'
function requiredSummary(required) {
  if (!required || required.length === 0) return '<span class="muted">無</span>';
  return required.map((r) => `${esc(r.course_no)} ${badge(r.status)}${r.expires_on ? `<span class="muted">（到期 ${esc(r.expires_on)}）</span>` : ''}`).join('　');
}
