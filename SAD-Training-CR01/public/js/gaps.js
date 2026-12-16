// UI-10 gap and expiring-soon lists (CR-01: FR-28, FR-29, FR-30)

const form = document.getElementById('filter');
let optionsLoaded = false;

function params() {
  const p = new URLSearchParams({
    view: form.view.value,
    department: form.department.value,
    job_role_id: form.job_role_id.value,
    course_id: form.course_id.value,
  });
  if (form.view.value === 'soon') p.set('days', form.days.value);
  return p;
}

async function load() {
  const data = await api('GET', '/api/gaps?' + params());
  if (!optionsLoaded) {
    const o = data.options;
    form.department.innerHTML = optionTags(o.departments.map((d) => ({ value: d, label: d })), '', '全部');
    form.job_role_id.innerHTML = optionTags(o.job_roles.map((r) => ({ value: r.id, label: r.name })), '', '全部');
    form.course_id.innerHTML = optionTags(o.courses.map((c) => ({ value: c.id, label: `${c.course_no} ${c.name}` })), '', '全部');
    optionsLoaded = true;
  }
  const people = new Set(data.rows.map((r) => r.emp_no)).size;
  document.getElementById('summary').innerHTML =
    `共 <strong>${data.rows.length}</strong> 筆，涉及 ${people} 位員工<span class="muted" style="font-size: 14px;">（今天 ${esc(data.today)}）</span>`;
  const tbody = document.getElementById('rows');
  if (data.rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="10" class="empty">查無符合條件的資料</td></tr>';
    return;
  }
  tbody.innerHTML = data.rows.map((r) => `
    <tr>
      <td>${esc(r.emp_no)}</td>
      <td>${esc(r.name)}</td>
      <td>${esc(r.department)}</td>
      <td>${esc(r.job_role)}</td>
      <td>${esc(`${r.course_no} ${r.course_name}`)}</td>
      <td>${badge(r.status)}</td>
      <td>${esc(r.last_done)}</td>
      <td>${esc(r.expires_on)}</td>
      <td>${daysLeftText(r.days_left)}</td>
      <td>${esc(r.signed_up_on)}</td>
    </tr>`).join('');
}

form.view.addEventListener('change', () => {
  document.getElementById('days-box').hidden = form.view.value !== 'soon';
  clearMessage();
  load().catch((err) => showMessage(err.message, 'error'));
});

form.addEventListener('submit', (e) => {
  e.preventDefault();
  clearMessage();
  load().catch((err) => showMessage(err.message, 'error'));
});

// Download through fetch so an error message can be shown on the page
document.getElementById('export').addEventListener('click', async () => {
  clearMessage();
  try {
    const res = await fetch('/api/gaps/csv?' + params());
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || '系統發生錯誤');
    }
    const name = decodeURIComponent((res.headers.get('Content-Disposition') || '').split("UTF-8''")[1] || 'export.csv');
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showMessage(`已匯出 ${name}`, 'ok');
  } catch (err) {
    showMessage(err.message, 'error');
  }
});

initPage({ hrOnly: true }).then(load).catch((err) => showMessage(err.message, 'error'));
