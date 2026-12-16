// UI-08 employee accounts (FR-ADM-02, FR-ADM-03)

// The 清除 button has id="reset", which hides form.reset(), so the method is called from the prototype.
const form = document.getElementById('emp-form');
let rows = [];
let jobRoles = [];
let editingId = null;

// CR-01: active roles, plus the employee's current role even if it was stopped
function roleOptions(current) {
  const items = jobRoles
    .filter((r) => r.is_active || r.id === current)
    .map((r) => ({ value: r.id, label: r.name + (r.is_active ? '' : '（停用）') }));
  form.job_role_id.innerHTML = optionTags(items, current ?? '', '未設定（不追蹤）');
}

function resetForm() {
  editingId = null;
  HTMLFormElement.prototype.reset.call(form);
  document.getElementById('form-title').textContent = '新增員工';
  document.getElementById('pw-label').textContent = '密碼';
  roleOptions(null);
}

async function load() {
  ({ rows, job_roles: jobRoles } = await api('GET', '/api/admin/employees'));
  if (!editingId) roleOptions(null);
  document.getElementById('rows').innerHTML = rows.map((p) => `
    <tr>
      <td>${esc(p.emp_no)}</td>
      <td>${esc(p.name)}</td>
      <td>${esc(p.department)}</td>
      <td>${esc(p.job_title)}</td>
      <td>${p.job_role ? esc(p.job_role) : '<span class="muted">未設定</span>'}</td>
      <td>${esc(p.hire_date)}</td>
      <td>${p.role === 0 ? '人資' : '員工'}</td>
      <td>${p.is_active ? '在職' : '<span class="muted">離職</span>'}</td>
      <td>
        <button class="small secondary" data-edit="${p.id}">修改</button>
        <button class="small secondary" data-active="${p.id}">${p.is_active ? '停用' : '啟用'}</button>
      </td>
    </tr>`).join('');
}

document.getElementById('rows').addEventListener('click', async (e) => {
  const editBtn = e.target.closest('button[data-edit]');
  const activeBtn = e.target.closest('button[data-active]');
  if (editBtn) {
    const p = rows.find((r) => r.id === Number(editBtn.dataset.edit));
    editingId = p.id;
    form.emp_no.value = p.emp_no;
    form.name.value = p.name;
    form.department.value = p.department;
    form.job_title.value = p.job_title;
    form.hire_date.value = p.hire_date;
    form.role.value = String(p.role);
    roleOptions(p.job_role_id);
    form.password.value = '';
    document.getElementById('form-title').textContent = `修改員工 ${p.emp_no}`;
    document.getElementById('pw-label').textContent = '新密碼（留空表示不變更）';
    clearMessage();
  } else if (activeBtn) {
    const p = rows.find((r) => r.id === Number(activeBtn.dataset.active));
    try {
      const { message } = await api('PUT', `/api/admin/employees/${p.id}/active`, { is_active: p.is_active ? 0 : 1 });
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
    emp_no: form.emp_no.value,
    name: form.name.value,
    department: form.department.value,
    job_title: form.job_title.value,
    hire_date: form.hire_date.value,
    role: Number(form.role.value),
    job_role_id: form.job_role_id.value,
    password: form.password.value,
  };
  try {
    const { message } = editingId
      ? await api('PUT', `/api/admin/employees/${editingId}`, body)
      : await api('POST', '/api/admin/employees', body);
    showMessage(message, 'ok');
    resetForm();
    load();
  } catch (err) {
    showMessage(err.message, 'error');
  }
});

initPage({ hrOnly: true }).then(load).catch((err) => showMessage(err.message, 'error'));
