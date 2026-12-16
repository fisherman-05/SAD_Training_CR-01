// UI-09 job roles and required courses (CR-01: FR-26, FR-27)

// The 清除 button has id="reset", which hides form.reset(), so the method is called from the prototype.
const form = document.getElementById('role-form');
let rows = [];
let courses = [];
let editingId = null;

// Active initial courses, plus courses already set on the role being edited.
// Refresher courses are not listed: completing one counts as its initial course.
function renderChecks(selected = []) {
  document.getElementById('course-checks').innerHTML = courses
    .filter((c) => (c.is_active && !c.renews_course_id) || selected.includes(c.id))
    .map((c) => `<label><input type="checkbox" value="${c.id}"${selected.includes(c.id) ? ' checked' : ''}>
      ${esc(`${c.course_no} ${c.name}`)}${c.is_active ? '' : '（停用）'}</label>`)
    .join('');
}

function resetForm() {
  editingId = null;
  HTMLFormElement.prototype.reset.call(form);
  renderChecks();
  document.getElementById('form-title').textContent = '新增職務';
}

async function load() {
  ({ rows, courses } = await api('GET', '/api/job-roles'));
  if (!editingId) renderChecks();
  const tbody = document.getElementById('rows');
  if (rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty">還沒有職務</td></tr>';
    return;
  }
  tbody.innerHTML = rows.map((r) => `
    <tr>
      <td>${esc(r.name)}</td>
      <td>${r.courses.length ? r.courses.map((c) => esc(`${c.course_no} ${c.name}`)).join('、') : '<span class="muted">尚未設定</span>'}</td>
      <td>${r.active_count}</td>
      <td>${r.is_active ? '啟用' : '<span class="muted">停用</span>'}</td>
      <td>
        <button class="small secondary" data-edit="${r.id}">修改</button>
        <button class="small secondary" data-active="${r.id}">${r.is_active ? '停用' : '啟用'}</button>
      </td>
    </tr>`).join('');
}

document.getElementById('rows').addEventListener('click', async (e) => {
  const editBtn = e.target.closest('button[data-edit]');
  const activeBtn = e.target.closest('button[data-active]');
  if (editBtn) {
    const r = rows.find((x) => x.id === Number(editBtn.dataset.edit));
    editingId = r.id;
    form.name.value = r.name;
    renderChecks(r.courses.map((c) => c.course_id));
    document.getElementById('form-title').textContent = `修改職務 ${r.name}`;
    clearMessage();
  } else if (activeBtn) {
    const r = rows.find((x) => x.id === Number(activeBtn.dataset.active));
    try {
      const { message } = await api('PUT', `/api/job-roles/${r.id}/active`, { is_active: r.is_active ? 0 : 1 });
      showMessage(message, 'ok');
    } catch (err) {
      showMessage(err.message, 'error');
    }
    load();
  }
});

document.getElementById('reset').addEventListener('click', () => { resetForm(); clearMessage(); });

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    name: form.name.value,
    course_ids: [...document.querySelectorAll('#course-checks input:checked')].map((i) => Number(i.value)),
  };
  try {
    const { message } = editingId
      ? await api('PUT', `/api/job-roles/${editingId}`, body)
      : await api('POST', '/api/job-roles', body);
    showMessage(message, 'ok');
    resetForm();
    load();
  } catch (err) {
    showMessage(err.message, 'error');
  }
});

initPage({ hrOnly: true }).then(load).catch((err) => showMessage(err.message, 'error'));
