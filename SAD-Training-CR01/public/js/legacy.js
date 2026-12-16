// UI-11 legacy completions before go-live (CR-01: FR-32). Entries cannot be edited or deleted, for traceability.

// The 清除 button has id="reset", which hides form.reset(), so the method is called from the prototype.
const form = document.getElementById('legacy-form');
let optionsLoaded = false;

async function load() {
  const data = await api('GET', '/api/legacy');
  if (!optionsLoaded) {
    form.employee_id.innerHTML = optionTags(
      data.employees.map((e) => ({ value: e.id, label: `${e.emp_no} ${e.name}（${e.department}）` })), '', '請選擇員工');
    form.course_id.innerHTML = optionTags(
      data.courses.map((c) => ({ value: c.id, label: `${c.course_no} ${c.name}` })), '', '請選擇課程');
    document.getElementById('rule').textContent =
      `只能補登 ${data.go_live} 系統上線以前完成的訓練，並註明依據（例如紙本簽到表的存放位置）。補登紀錄只用來判斷缺訓與到期，不計入梯次名單與累計時數，儲存後不能修改或刪除。`;
    optionsLoaded = true;
  }
  const tbody = document.getElementById('rows');
  if (data.rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty">目前沒有補登紀錄</td></tr>';
    return;
  }
  tbody.innerHTML = data.rows.map((r) => `
    <tr>
      <td>${esc(r.emp_no)}</td>
      <td>${esc(r.name)}</td>
      <td>${esc(`${r.course_no} ${r.course_name}`)}</td>
      <td>${esc(r.completed_on)}</td>
      <td>${esc(r.evidence)}</td>
      <td>${esc(r.created_by_name)}</td>
      <td>${esc(shortTime(r.created_at))}</td>
    </tr>`).join('');
}

document.getElementById('reset').addEventListener('click', () => { HTMLFormElement.prototype.reset.call(form); clearMessage(); });

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const { message } = await api('POST', '/api/legacy', {
      employee_id: form.employee_id.value,
      course_id: form.course_id.value,
      completed_on: form.completed_on.value,
      evidence: form.evidence.value,
    });
    showMessage(message, 'ok');
    HTMLFormElement.prototype.reset.call(form);
    load();
  } catch (err) {
    showMessage(err.message, 'error');
  }
});

initPage({ hrOnly: true }).then(load).catch((err) => showMessage(err.message, 'error'));
