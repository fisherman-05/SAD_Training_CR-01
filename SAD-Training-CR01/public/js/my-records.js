// UI-03 my training records (FR-ENR-04)

// One row per sign-up
function recordRows(rows) {
  if (rows.length === 0) return '<tr><td colspan="8" class="empty">還沒有訓練紀錄</td></tr>';
  return rows.map((r) => `
    <tr>
      <td>${esc(r.session_date)}</td>
      <td>${esc(r.course_name)}</td>
      <td>${esc(r.category)}</td>
      <td>${hoursText(r.hours)}</td>
      <td>${badge(r.display_status)}</td>
      <td>${badge(r.result)}</td>
      <td>${expiryCell(r)}</td>
      <td>${esc(r.note)}</td>
    </tr>`).join('');
}

async function load() {
  const { rows, total_hours: total, job_role: role, required } = await api('GET', '/api/my/records');
  document.getElementById('summary').innerHTML = `累計完成時數 <strong>${hoursText(total)}</strong> 小時`;
  // CR-01, FR-14
  document.getElementById('required-box').innerHTML = role
    ? `<div class="sub-title">應受訓課程（職務：${esc(role)}）</div>${requiredSummary(required)}`
    : '<span class="muted">尚未設定職務，沒有應受訓課程。</span>';
  document.getElementById('rows').innerHTML = recordRows(rows);
}

initPage().then(load).catch((err) => showMessage(err.message, 'error'));
