// UI-07 course management (FR-ADM-01). No delete button on purpose.

// The 清除 button has id="reset", which hides form.reset(), so the method is called from the prototype.
const form = document.getElementById('course-form');
let rows = [];
let editingId = null;

// CR-01: only initial courses (not refreshers themselves) can be a refresher's target
function renewOptions(selfId, selected) {
  const items = rows
    .filter((c) => !c.renews_course_id && c.id !== selfId)
    .map((c) => ({ value: c.id, label: `${c.course_no} ${c.name}` }));
  form.renews_course_id.innerHTML = optionTags(items, selected ?? '', '無（這門課本身是初訓或一般課程）');
  syncMonths();
}

// BR-08: a refresher has no months of its own, so lock the field and show the initial course's months
function monthsText(m) {
  return m ? `${m} 個月` : '無期限';
}
function syncMonths() {
  const target = rows.find((c) => String(c.id) === form.renews_course_id.value);
  form.valid_months.disabled = Boolean(target);
  if (target) form.valid_months.value = '';
  document.getElementById('months-note').textContent = target
    ? `依 ${target.course_no} 計算：${monthsText(target.valid_months)}`
    : '';
}
form.renews_course_id.addEventListener('change', syncMonths);

function resetForm() {
  editingId = null;
  HTMLFormElement.prototype.reset.call(form);
  renewOptions(null, null);
  document.getElementById('form-title').textContent = '新增課程';
}

async function load() {
  const data = await api('GET', '/api/admin/courses');
  rows = data.rows;
  if (!editingId) renewOptions(null, null);
  if (!form.category.options.length) {
    form.category.innerHTML = optionTags(data.categories.map((c) => ({ value: c, label: c })), '', '請選擇');
  }
  document.getElementById('rows').innerHTML = rows.map((c) => `
    <tr>
      <td>${esc(c.course_no)}</td>
      <td>${esc(c.name)}</td>
      <td>${esc(c.category)}</td>
      <td>${hoursText(c.hours)}</td>
      <td>${c.renews_course_id
        ? `<span class="muted">依 ${esc(c.renews_course_no)}（${monthsText((rows.find((t) => t.id === c.renews_course_id) || {}).valid_months)}）</span>`
        : (c.valid_months ? `${c.valid_months} 個月` : '<span class="muted">無期限</span>')}</td>
      <td>${c.renews_course_no ? esc(`${c.renews_course_no} 的複訓`) : '<span class="muted">—</span>'}</td>
      <td>${esc(c.description)}</td>
      <td>${c.session_count}</td>
      <td>${c.is_active ? '啟用' : '<span class="muted">停用</span>'}</td>
      <td>
        <button class="small secondary" data-edit="${c.id}">修改</button>
        <button class="small secondary" data-active="${c.id}">${c.is_active ? '停用' : '啟用'}</button>
      </td>
    </tr>`).join('');
}

document.getElementById('rows').addEventListener('click', async (e) => {
  const editBtn = e.target.closest('button[data-edit]');
  const activeBtn = e.target.closest('button[data-active]');
  if (editBtn) {
    const c = rows.find((r) => r.id === Number(editBtn.dataset.edit));
    editingId = c.id;
    form.course_no.value = c.course_no;
    form.name.value = c.name;
    form.category.value = c.category;
    form.hours.value = c.hours;
    form.description.value = c.description || '';
    form.valid_months.value = c.valid_months ?? '';
    renewOptions(c.id, c.renews_course_id);
    document.getElementById('form-title').textContent = `修改課程 ${c.course_no}`;
    clearMessage();
  } else if (activeBtn) {
    const c = rows.find((r) => r.id === Number(activeBtn.dataset.active));
    try {
      const { message } = await api('PUT', `/api/admin/courses/${c.id}/active`, { is_active: c.is_active ? 0 : 1 });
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
    course_no: form.course_no.value,
    name: form.name.value,
    category: form.category.value,
    hours: form.hours.value,
    description: form.description.value,
    valid_months: form.valid_months.value,
    renews_course_id: form.renews_course_id.value,
  };
  try {
    const { message } = editingId
      ? await api('PUT', `/api/admin/courses/${editingId}`, body)
      : await api('POST', '/api/admin/courses', body);
    showMessage(message, 'ok');
    resetForm();
    load();
  } catch (err) {
    showMessage(err.message, 'error');
  }
});

initPage({ hrOnly: true }).then(load).catch((err) => showMessage(err.message, 'error'));
