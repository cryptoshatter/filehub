// ===== 🔧 State =====
const TK = 'fbtk';
let isRegister = false, currentView = 'grid', currentSort = 'date', ctxFile = null, allFiles = [];

// ===== 🔌 DOM =====
const $ = id => document.getElementById(id);
const authOverlay = $('authOverlay'), mainContent = $('mainContent');

// ===== 💬 Toast =====
function toast(msg, type) {
  type = type || 'info';
  const el = document.createElement('div');
  el.className = 'toast toast-' + type; el.textContent = msg;
  $('toastContainer').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 300); }, 2800);
}

// ===== 🌐 API =====
const API_BASE = 'https://1324133122-gic283czvg.ap-chengdu.tencentscf.com';
function api(url, opts) {
  opts = opts || {};
  const token = localStorage.getItem(TK);
  opts.headers = opts.headers || {};
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  return fetch(url.startsWith('http') ? url : API_BASE + url, opts).then(r => {
    if (r.status === 401) { localStorage.removeItem(TK); showAuth(); throw new Error('未登录'); }
    return r;
  });
}

// ===== 🔐 Auth =====
function showAuth() {
  authOverlay.style.display = 'flex'; mainContent.style.display = 'none';
  $('usernameInput').value = ''; $('passwordInput').value = '';
  $('authError').textContent = '';
}
$('switchLink').addEventListener('click', e => {
  e.preventDefault(); isRegister = !isRegister;
  $('authTitle').textContent = isRegister ? '✨ 创建账号' : '👋 欢迎回来';
  $('authBtn').textContent = isRegister ? '🚀 注册' : '🚀 登录';
  document.querySelector('.auth-sub').textContent = isRegister ? '注册一个新账号' : '登录继续管理文件';
  $('authError').textContent = '';
});
$('pwToggle').addEventListener('click', () => {
  const pw = $('passwordInput');
  pw.type = pw.type === 'password' ? 'text' : 'password';
  $('pwToggle').textContent = pw.type === 'password' ? '👁️' : '🙈';
});
function doAuth(ep) {
  const u = $('usernameInput').value.trim(), p = $('passwordInput').value.trim();
  if (!u || !p) return;
  $('authBtn').disabled = true; $('authBtn').textContent = '⏳';
  fetch(API_BASE + '/api/' + ep, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: p }) })
    .then(r => r.json()).then(d => {
      if (d.token) { localStorage.setItem(TK, d.token); localStorage.setItem('fbu', d.username); showMain(d.username); }
      else $('authError').textContent = d.error || '失败';
    }).catch(() => $('authError').textContent = '网络错误')
    .finally(() => { $('authBtn').disabled = false; $('authBtn').textContent = isRegister ? '🚀 注册' : '🚀 登录'; });
}
$('authBtn').addEventListener('click', () => doAuth(isRegister ? 'register' : 'login'));
$('passwordInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('authBtn').click(); });
$('logoutLink').addEventListener('click', e => { e.preventDefault(); localStorage.removeItem(TK); localStorage.removeItem('fbu'); showAuth(); });

// ===== 🏠 Main =====
async function showMain(username) {
  authOverlay.style.display = 'none'; mainContent.style.display = 'flex';
  $('sidebarUser').textContent = username;
  switchTab('files'); loadFiles();
  try { const r = await api('/api/me'); const d = await r.json(); if (d.admin) document.querySelectorAll('.admin-only').forEach(el => el.classList.remove('hidden')); } catch(e) {}
  initTheme();
}

// ===== 📑 Tabs =====
function switchTab(tab) {
  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  const t = $('tab-' + tab); if (t) t.classList.add('active');
  const n = document.querySelector('[data-tab="' + tab + '"]'); if (n) n.classList.add('active');
  if (tab === 'admin') { loadAdminUsers(); loadAdminFiles(); }
}
document.querySelectorAll('.nav-item').forEach(el => el.addEventListener('click', e => { e.preventDefault(); switchTab(el.dataset.tab); }));

// ===== 📤 Upload =====
function showUpload() { $('uploadModal').classList.remove('hidden'); $('fileInput').value = ''; $('uploadQueue').classList.add('hidden'); $('uploadZone').classList.remove('hidden'); }
$('uploadBtn').addEventListener('click', showUpload);
$('emptyUploadBtn').addEventListener('click', showUpload);
$('closeModal').addEventListener('click', () => $('uploadModal').classList.add('hidden'));
$('uploadModal').addEventListener('click', e => { if (e.target === $('uploadModal')) $('uploadModal').classList.add('hidden'); });
$('pickBtn').addEventListener('click', () => $('fileInput').click());
$('uploadZone').addEventListener('click', e => { if (e.target.tagName !== 'BUTTON') $('fileInput').click(); });
$('fileInput').addEventListener('change', () => { for (const f of $('fileInput').files) queueUpload(f); });
$('uploadZone').addEventListener('dragover', e => { e.preventDefault(); $('uploadZone').classList.add('drag'); });
$('uploadZone').addEventListener('dragleave', () => $('uploadZone').classList.remove('drag'));
$('uploadZone').addEventListener('drop', e => { e.preventDefault(); $('uploadZone').classList.remove('drag'); for (const f of e.dataTransfer.files) queueUpload(f); });
document.addEventListener('keydown', e => { if (e.ctrlKey && e.key === 'v' && !$('uploadModal').classList.contains('hidden')) { const items = (e.clipboardData || window.clipboardData)?.items; if (items) for (const item of items) { if (item.kind === 'file') { queueUpload(item.getAsFile()); break; } } } });

function queueUpload(file) {
  $('uploadZone').classList.add('hidden'); $('uploadQueue').classList.remove('hidden');
  const id = 'uq_' + Date.now();
  const html = `<div class="upload-item" id="${id}">
    <div class="ui-icon">📄</div><div class="ui-info"><div class="ui-name">${esc(file.name)}</div><div class="ui-bar"><div class="ui-fill" id="${id}_fill"></div></div></div><div class="ui-pct" id="${id}_pct">0%</div></div>`;
  $('uploadQueue').insertAdjacentHTML('beforeend', html);

  const fd = new FormData(); fd.append('file', file);
  const xhr = new XMLHttpRequest(); xhr.open('POST', '/api/upload');
  const token = localStorage.getItem(TK); if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token);
  xhr.upload.addEventListener('progress', e => {
    if (e.lengthComputable) { const pct = Math.round(e.loaded / e.total * 100); $(id + '_fill').style.width = pct + '%'; $(id + '_pct').textContent = pct + '%'; }
  });
  xhr.addEventListener('load', () => {
    if (xhr.status === 200) { const r = JSON.parse(xhr.responseText); toast('✅ ' + r.filename, 'success'); loadFiles(); }
    else if (xhr.status === 401) { localStorage.removeItem(TK); showAuth(); }
    else { let m = '上传失败'; try { m = JSON.parse(xhr.responseText).error || m; } catch(_){} toast('❌ ' + m, 'error'); }
    const el = $(id); if (el) { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 300); }
    if ($('uploadQueue').children.length === 0) { $('uploadQueue').classList.add('hidden'); $('uploadZone').classList.remove('hidden'); }
  });
  xhr.addEventListener('error', () => { toast('❌ 网络错误', 'error'); const el = $(id); if (el) el.remove(); });
  xhr.send(fd);
}

document.addEventListener('dragover', e => { if (!mainContent.style.display || mainContent.style.display === 'none') return; e.preventDefault(); });
document.addEventListener('drop', e => {
  if (!mainContent.style.display || mainContent.style.display === 'none') return;
  // 不在上传弹窗内的话，打开上传弹窗
  if ($('uploadModal').classList.contains('hidden')) { e.preventDefault(); showUpload(); }
});

// ===== 📂 Files =====
async function loadFiles() {
  try {
    const r = await api('/api/files'); allFiles = await r.json();
    $('fileCount').textContent = allFiles.length;
    if (!allFiles.length) { $('emptyState').classList.remove('hidden'); $('fileGrid').innerHTML = ''; $('fileTableBody').innerHTML = ''; return; }
    $('emptyState').classList.add('hidden');
    sortAndRender();
  } catch(e) {}
}

function sortAndRender() {
  let sorted = [...allFiles];
  if (currentSort === 'date') sorted.sort((a, b) => new Date(b.date) - new Date(a.date));
  else if (currentSort === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name));
  else if (currentSort === 'size') sorted.sort((a, b) => b.size - a.size);
  else if (currentSort === 'type') sorted.sort((a, b) => (a.name.split('.').pop() || '').localeCompare(b.name.split('.').pop() || ''));
  const q = ($('searchInput').value || '').toLowerCase();
  if (q) sorted = sorted.filter(f => f.name.toLowerCase().includes(q));
  renderGrid(sorted); renderTable(sorted);
}

function renderGrid(files) {
  $('fileGrid').innerHTML = files.map(f => `
    <div class="file-card" data-name="${escJs(f.name)}" ondblclick="previewFile('${escJs(f.name)}')" oncontextmenu="showCtx(event,'${escJs(f.name)}')">
      <div class="card-icon">${icon(f.name)}</div>
      <div class="card-name">${esc(f.name)}</div>
      <div class="card-meta">${fmtSize(f.size)} · ${fmtDateS(f.date)}</div>
      <div class="card-btns">
        <button class="btn btn-outline btn-sm" onclick="dl('${escJs(f.name)}');event.stopPropagation()">⬇</button>
        <button class="btn btn-outline btn-sm" style="color:var(--danger)" onclick="rm('${escJs(f.name)}');event.stopPropagation()">🗑</button>
      </div>
    </div>`).join('');
}

function renderTable(files) {
  $('fileTableBody').innerHTML = files.map(f => `<tr>
    <td>${icon(f.name)}</td><td class="file-name" title="${esc(f.name)}">${esc(f.name)}</td><td>${fmtSize(f.size)}</td><td>${fmtDateS(f.date)}</td>
    <td class="actions"><button class="btn btn-outline btn-sm" onclick="dl('${escJs(f.name)}')">⬇</button><button class="btn btn-outline btn-sm" style="color:var(--danger)" onclick="rm('${escJs(f.name)}')">🗑</button></td></tr>`).join('');
}

$('searchInput').addEventListener('input', sortAndRender);
document.querySelectorAll('.sort-btn').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('.sort-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active'); currentSort = btn.dataset.sort; sortAndRender();
}));
document.querySelectorAll('.vs-btn').forEach(btn => btn.addEventListener('click', () => {
  currentView = btn.dataset.view;
  document.querySelectorAll('.vs-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  $('fileGrid').style.display = currentView === 'grid' ? 'grid' : 'none';
  $('fileTableWrap').classList.toggle('hidden', currentView !== 'list');
}));

// ===== 🔍 Preview =====
let previewFileName = null;
async function previewFile(name) {
  previewFileName = name; $('previewModal').classList.remove('hidden');
  $('previewName').textContent = name;
  $('previewSize').textContent = ''; $('previewDate').textContent = ''; $('previewOwner').textContent = '';
  const ext = (name || '').split('.').pop().toLowerCase();
  const imgExts = ['jpg','jpeg','png','gif','webp','svg','bmp','ico'];
  if (imgExts.includes(ext)) {
    const r = await api('/api/download/' + encodeURIComponent(name));
    const blob = await r.blob();
    $('previewBody').innerHTML = '<img src="' + URL.createObjectURL(blob) + '" alt="preview">';
  } else {
    $('previewBody').innerHTML = '<div class="preview-generic">' + icon(name) + '<p>暂不支持预览此格式</p></div>';
  }
  const f = allFiles.find(x => x.name === name);
  if (f) { $('previewSize').textContent = fmtSize(f.size); $('previewDate').textContent = fmtDate(f.date); $('previewOwner').textContent = f.owner || '-'; }
}
window.previewFile = previewFile;
$('closePreview').addEventListener('click', () => $('previewModal').classList.add('hidden'));
$('previewModal').addEventListener('click', e => { if (e.target === $('previewModal')) $('previewModal').classList.add('hidden'); });
$('previewDl').addEventListener('click', () => { if (previewFileName) dl(previewFileName); });
$('previewDel').addEventListener('click', () => { if (previewFileName) { rm(previewFileName); $('previewModal').classList.add('hidden'); } });

// ===== 🖱️ Context Menu =====
function showCtx(e, name) {
  e.preventDefault(); ctxFile = name;
  const menu = $('ctxMenu'); menu.classList.remove('hidden');
  menu.style.left = e.clientX + 'px'; menu.style.top = e.clientY + 'px';
  // keep menu in viewport
  const r = menu.getBoundingClientRect();
  if (r.right > window.innerWidth) menu.style.left = (e.clientX - r.width) + 'px';
  if (r.bottom > window.innerHeight) menu.style.top = (e.clientY - r.height) + 'px';
}
window.showCtx = showCtx;
$('ctxMenu').addEventListener('click', e => {
  const action = e.target.closest('.ctx-item')?.dataset.action;
  if (!action || !ctxFile) return;
  $('ctxMenu').classList.add('hidden');
  if (action === 'download') dl(ctxFile);
  else if (action === 'preview') previewFile(ctxFile);
  else if (action === 'delete') rm(ctxFile);
  ctxFile = null;
});
document.addEventListener('click', () => $('ctxMenu').classList.add('hidden'));

// ===== ⬇️ Download =====
async function dl(name) {
  try {
    const r = await api('/api/download/' + encodeURIComponent(name));
    if (r.redirected) { window.location.href = r.url; return; }
    const blob = await r.blob(); const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
  } catch(e) {}
}
window.dl = dl;

// ===== 🗑️ Delete =====
async function rm(name) {
  if (!confirm('🗑️ 确定删除 "' + name + '"？')) return;
  try {
    const r = await api('/api/file/' + encodeURIComponent(name), { method: 'DELETE' });
    if (r.ok) { toast('✅ 已删除', 'success'); loadFiles(); } else { const d = await r.json(); toast('❌ ' + d.error, 'error'); }
  } catch(e) {}
}
window.rm = rm;

// ===== 🛡️ Admin =====
async function loadAdminUsers() {
  try {
    const r = await api('/api/admin/users'); const users = await r.json();
    $('adminUserTbody').innerHTML = users.map(u => `<tr>
      <td>${esc(u.username)}</td><td>${u.admin ? '👑' : '👤'}</td><td>${u.createdAt ? fmtDate(u.createdAt) : '-'}</td>
      <td>${u.admin ? '' : '<button class="btn btn-outline btn-sm" style="color:var(--danger)" onclick="admDel(\'' + escJs(u.username) + '\')">🗑</button>'}</td></tr>`).join('');
  } catch(e) {}
}
async function admDel(un) {
  if (!confirm('🗑️ 删除用户 "' + un + '"？')) return;
  const r = await api('/api/admin/user/' + encodeURIComponent(un), { method: 'DELETE' });
  if (r.ok) { toast('✅ 已删除', 'success'); loadAdminUsers(); } else { const d = await r.json(); toast('❌ ' + d.error, 'error'); }
}
window.admDel = admDel;

$('adminAddBtn').addEventListener('click', async () => {
  const u = $('newUsername').value.trim(), p = $('newPassword').value.trim();
  if (!u || !p) return toast('填写用户名和密码', 'error');
  const r = await api('/api/admin/user', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: p }) });
  if (r.ok) { $('newUsername').value = ''; $('newPassword').value = ''; loadAdminUsers(); toast('✅ 已创建', 'success'); }
  else { const d = await r.json(); toast('❌ ' + d.error, 'error'); }
});
$('syncBtn').addEventListener('click', async () => {
  const r = await api('/api/admin/sync', { method: 'POST' }); const d = await r.json();
  if (r.ok) { toast('✅ ' + d.message + ' (' + d.count + ')', 'success'); loadAdminUsers(); } else toast('❌ ' + d.error, 'error');
});
$('recoverBtn').addEventListener('click', async () => {
  const un = $('recoverInput').value.trim(); if (!un) return toast('输入用户名', 'error');
  const r = await api('/api/admin/sync-user', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: un }) });
  const d = await r.json();
  if (r.ok) { $('recoverInput').value = ''; loadAdminUsers(); toast('✅ ' + d.message, 'success'); } else toast('❌ ' + d.error, 'error');
});

async function loadAdminFiles() {
  try {
    const r = await api('/api/admin/files'); const files = await r.json();
    const tbody = $('adminFileTbody');
    if (!files.length) { tbody.innerHTML = '<tr class="empty-row"><td colspan="5">暂无文件</td></tr>'; return; }
    tbody.innerHTML = files.map(f => `<tr>
      <td class="file-name" title="${esc(f.name)}">${esc(f.name)}</td><td>${fmtSize(f.size)}</td><td>${esc(f.owner||'-')}</td><td>${fmtDateS(f.date)}</td>
      <td><button class="btn btn-outline btn-sm" style="color:var(--danger)" onclick="admDelFile('${escJs(f.owner||'')}','${escJs(f.name)}')">🗑</button></td></tr>`).join('');
  } catch(e) {}
}
async function admDelFile(owner, name) {
  if (!confirm('🗑️ 删除 [' + owner + '] 的 "' + name + '"？')) return;
  const r = await api('/api/admin/file/' + encodeURIComponent(owner) + '/' + encodeURIComponent(name), { method: 'DELETE' });
  if (r.ok) { toast('✅ 已删除', 'success'); loadAdminFiles(); loadFiles(); } else { const d = await r.json(); toast('❌ ' + d.error, 'error'); }
}
window.admDelFile = admDelFile;
$('adminRefreshBtn').addEventListener('click', loadAdminFiles);

// ===== 🌙 Theme =====
function initTheme() {
  const saved = localStorage.getItem('theme');
  if (saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme:dark)').matches)) {
    document.body.classList.add('dark'); $('themeToggle').textContent = '☀️';
  }
}
$('themeToggle').addEventListener('click', () => {
  document.body.classList.toggle('dark');
  const isDark = document.body.classList.contains('dark');
  $('themeToggle').textContent = isDark ? '☀️' : '🌙';
  localStorage.setItem('theme', isDark ? 'dark' : 'light');
});

// ===== 🛠️ Utils =====
function fmtSize(b) { if (!b) return '0 B'; const u = ['B','KB','MB','GB']; const i = Math.min(Math.floor(Math.log(b)/Math.log(1024)), u.length-1); return (b/Math.pow(1024,i)).toFixed(i===0?0:2)+' '+u[i]; }
function fmtDate(d) { const D = new Date(d), p = n => String(n).padStart(2,'0'); return D.getFullYear()+'-'+p(D.getMonth()+1)+'-'+p(D.getDate())+' '+p(D.getHours())+':'+p(D.getMinutes()); }
function fmtDateS(d) { const D = new Date(d), p = n => String(n).padStart(2,'0'); return D.getFullYear()+'-'+p(D.getMonth()+1)+'-'+p(D.getDate()); }
function esc(s) { const d = document.createElement('div'); d.textContent = s||''; return d.innerHTML; }
function escJs(s) { s = s||''; return s.replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/"/g,'\\"'); }
function icon(n) { const e = (n||'').split('.').pop().toLowerCase(); const m = { jpg:'🖼️',jpeg:'🖼️',png:'🖼️',gif:'🖼️',webp:'🖼️',svg:'🖼️',bmp:'🖼️', mp4:'🎬',mkv:'🎬',avi:'🎬',mov:'🎬',webm:'🎬', mp3:'🎵',wav:'🎵',flac:'🎵',aac:'🎵',ogg:'🎵', pdf:'📕',doc:'📝',docx:'📝',xls:'📊',xlsx:'📊',ppt:'📽️',pptx:'📽️', zip:'📦',rar:'📦','7z':'📦',tar:'📦',gz:'📦', txt:'📄',md:'📄',json:'📄',xml:'📄',html:'🌐',css:'🎨',js:'⚡',exe:'⚙️',apk:'📱' }; return m[e]||'📎'; }

// ===== 🚀 Init =====
const token = localStorage.getItem(TK), savedUser = localStorage.getItem('fbu');
if (token && savedUser) showMain(savedUser); else showAuth();
