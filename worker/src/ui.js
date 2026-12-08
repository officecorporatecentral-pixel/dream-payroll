/** Mobile-friendly admin UI. The Worker serves this as one HTML page. */
export function page() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dream Payroll</title>
<style>
:root { --navy:#1f3a5f; --ink:#1c2430; --muted:#5c6775; --line:#d5dbe3; --paper:#f4f6f8; --card:#fff; --bad:#8d1d1d; --ok:#0f6b45; --amber:#8a5a00; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body { margin:0; font:15px/1.45 "Segoe UI", system-ui, sans-serif; color:var(--ink); background:var(--paper); }
button, input, select, textarea { font:inherit; color:inherit; }
button { cursor:pointer; }
header { display:flex; flex-wrap:wrap; gap:8px 12px; align-items:center; padding:10px 14px; background:var(--navy); color:#fff; }
header .brand { font-weight:700; letter-spacing:.02em; }
header nav { display:flex; flex-wrap:wrap; gap:6px; }
header nav button, header .ghost { background:transparent; color:#fff; border:1px solid rgba(255,255,255,.35); border-radius:999px; padding:6px 10px; }
header nav button.on { background:#fff; color:var(--navy); }
#co { opacity:.85; font-size:13px; }
main { padding:14px; max-width:1100px; margin:0 auto; }
.card { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:14px; margin-bottom:12px; }
.login-wrap { min-height:100vh; display:grid; place-items:center; padding:18px; }
.login-wrap .card { width:min(420px, 100%); }
h1 { font-size:22px; margin:0 0 8px; }
h2 { font-size:18px; margin:0 0 10px; }
label { display:block; font-size:12px; color:var(--muted); margin:8px 0 3px; }
input, select, textarea { width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:8px; background:#fff; }
textarea { min-height:90px; }
.row { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
@media (max-width:640px) { .row { grid-template-columns:1fr; } header { align-items:flex-start; } }
.btn { background:var(--navy); color:#fff; border:0; border-radius:8px; padding:8px 12px; }
.btn.secondary { background:#e8edf3; color:var(--navy); }
.btn.warn { background:var(--bad); }
.actions { display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; }
.msg { padding:8px 10px; border-radius:8px; margin:8px 0; }
.msg.bad { background:#fdecec; color:var(--bad); }
.msg.ok { background:#e8f6ef; color:var(--ok); }
.msg.amber { background:#fff6e0; color:var(--amber); }
.table-wrap { overflow-x:auto; -webkit-overflow-scrolling:touch; }
table { width:100%; border-collapse:collapse; min-width:640px; }
th, td { text-align:left; padding:7px 8px; border-bottom:1px solid var(--line); vertical-align:top; white-space:nowrap; }
th { font-size:12px; color:var(--muted); font-weight:600; }
td.num, th.num { text-align:right; font-variant-numeric:tabular-nums; }
tr.bad td { background:#fff5f5; }
tr.warn td { background:#fffaf0; }
.chips { display:flex; gap:6px; flex-wrap:wrap; }
.chips button { border:1px solid var(--line); background:#fff; border-radius:999px; padding:5px 10px; }
.chips button.on { background:var(--navy); color:#fff; border-color:var(--navy); }
#toast { position:fixed; bottom:14px; left:50%; transform:translateX(-50%); background:#142033; color:#fff; padding:10px 14px; border-radius:10px; display:none; max-width:min(520px, calc(100% - 24px)); z-index:20; }
#toast.on { display:block; }
.banner { background:#fff6e0; color:#6d4a00; padding:8px 14px; font-size:13px; }
.slip { border:1px solid #333; padding:14px; background:#fff; position:relative; }
.slip h3 { text-align:center; color:var(--navy); margin:8px 0; text-transform:uppercase; letter-spacing:.04em; font-size:14px; }
.slip .net { display:flex; justify-content:space-between; gap:8px; border:1px solid var(--navy); padding:8px 10px; margin-top:8px; }
.draft-mark { position:absolute; inset:30% 0 auto; text-align:center; font-size:42px; color:rgba(180,0,0,.18); transform:rotate(-18deg); font-weight:800; pointer-events:none; }
.file input { padding:6px; }
.hint { color:var(--muted); font-size:13px; }
.pager { display:flex; gap:8px; align-items:center; margin-top:8px; }
</style>
</head>
<body>
<div id="login" class="login-wrap">
  <form class="card" id="login-form">
    <h1>Dream Payroll</h1>
    <p class="hint">Admin sign-in. One password, set as a Worker secret.</p>
    <div id="login-msg"></div>
    <label>Username</label>
    <input name="username" autocomplete="username" value="admin" required>
    <label>Password</label>
    <input name="password" type="password" autocomplete="current-password" required>
    <div class="actions"><button class="btn" type="submit">Sign in</button></div>
  </form>
</div>
<div id="app" hidden>
  <header>
    <div class="brand">Dream Payroll</div>
    <div id="co"></div>
    <nav id="nav"></nav>
    <button class="ghost" id="signout" type="button">Sign out</button>
  </header>
  <div id="banner" class="banner" hidden></div>
  <main id="main"></main>
</div>
<div id="toast" role="status"></div>
<script>
const $ = (s, r=document) => r.querySelector(s);
const state = { view:'employees', dirty:false, month:0, year:0 };
function el(tag, attrs, kids) {
  const n = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([k, v]) => {
    if (v == null) return;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  });
  (kids || []).forEach((c) => { if (c != null) n.append(c.nodeType ? c : document.createTextNode(c)); });
  return n;
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 4200);
}
function msgBox(kind, text) { return el('div', { class:'msg ' + kind, text }); }
async function api(path, opts) {
  const res = await fetch(path, Object.assign({ credentials:'same-origin', headers:{ 'content-type':'application/json' } }, opts || {}));
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : await res.text();
  if (res.status === 401) {
    $('#app').hidden = true; $('#login').hidden = false;
    const m = (data && data.message) || 'Your session has ended. Sign in again.';
    $('#login-msg').replaceChildren(msgBox('bad', m));
    state.dirty = false;
    throw new Error(m);
  }
  if (!res.ok) {
    const err = new Error((data && data.message) || 'Request failed');
    err.data = data; throw err;
  }
  return data;
}
function guardLeave() {
  if (!state.dirty) return true;
  return confirm('You have unsaved changes. Leave anyway?');
}
function setDirty(form) {
  form.addEventListener('input', () => { state.dirty = true; });
}
$('#login-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  $('#login-msg').replaceChildren();
  try {
    await api('/api/login', { method:'POST', body: JSON.stringify({ username: fd.get('username'), password: fd.get('password') }) });
    $('#login').hidden = true; $('#app').hidden = false;
    await boot();
  } catch (e) { $('#login-msg').replaceChildren(msgBox('bad', e.message)); }
});
$('#signout').addEventListener('click', async () => {
  if (!guardLeave()) return;
  await api('/api/logout', { method:'POST', body:'{}' });
  state.dirty = false; $('#app').hidden = true; $('#login').hidden = false;
});
const NAV = [['employees','Employees'],['payroll','Payroll'],['structures','Structures'],['heads','Pay heads'],['masters','Masters'],['company','Company'],['email','Email']];
function renderNav() {
  $('#nav').replaceChildren(...NAV.map(([id, label]) => el('button', { type:'button', class: state.view===id?'on':'', text: label, onclick: () => { if (!guardLeave()) return; state.dirty=false; state.view=id; show(); } })));
}
async function boot() {
  const me = await api('/api/me');
  $('#co').textContent = me.company || '';
  const b = $('#banner');
  if (me.emailMode !== 'production') {
    b.hidden = false;
    b.textContent = 'Email mode: TEST. Every payslip email goes to the test inbox. Sent ' + me.testEmailsSent + ' of cap ' + me.testEmailCap + '.';
  } else { b.hidden = false; b.textContent = 'Email mode: PRODUCTION. Messages go to real employee addresses.'; }
  const savedM = localStorage.getItem('dp-month');
  const savedY = localStorage.getItem('dp-year');
  const now = new Date();
  state.month = savedM ? Number(savedM) : now.getMonth() + 1;
  state.year = savedY ? Number(savedY) : now.getFullYear();
  renderNav(); show();
}
async function show() {
  renderNav();
  const main = $('#main'); main.replaceChildren(el('p', { class:'hint', text:'Loading…' }));
  try {
    if (state.view === 'employees') await viewEmployees();
    else if (state.view === 'company') await viewCompany();
    else if (state.view === 'masters') await viewMasters();
    else if (state.view === 'heads') await viewHeads();
    else if (state.view === 'structures') await viewStructures();
    else if (state.view === 'payroll') await viewPayroll();
    else if (state.view === 'email') await viewEmail();
    else if (state.view === 'job') await viewJob();
  } catch (e) { if (!$('#app').hidden) main.replaceChildren(msgBox('bad', e.message)); }
}
function field(label, node) { return el('div', {}, [el('label', { text: label }), node]); }
function input(attrs) { return el('input', attrs); }

async function viewCompany() {
  const { company } = await api('/api/company');
  const form = el('form', { class:'card' });
  const keys = [['name','Company name'],['address','Address'],['phone','Phone'],['email','Email'],['pan','PAN'],['tan','TAN'],['gstin','GSTIN'],['pfCode','PF code'],['esicCode','ESIC code']];
  form.append(el('h2', { text:'Company' }));
  keys.forEach(([k, label]) => {
    const i = input({ name:k, value: company[k] || '', required: k==='name'||k==='address' ? 'required' : null });
    if (k === 'address') { const t = el('textarea', { name:k, text: company[k] || '' }); form.append(field(label, t)); }
    else form.append(field(label, i));
  });
  const box = el('div');
  form.append(box, el('div', { class:'actions' }, [el('button', { class:'btn', type:'submit', text:'Save details' })]));
  setDirty(form);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const body = {};
    new FormData(form).forEach((v, k) => { body[k] = v; });
    try {
      const res = await api('/api/company', { method:'PUT', body: JSON.stringify(body) });
      state.dirty = false; toast(res.message); $('#co').textContent = res.company.name; box.replaceChildren(msgBox('ok', res.message));
    } catch (e) { box.replaceChildren(msgBox('bad', (e.data && e.data.errors || [e.message]).join(' '))); }
  });
  $('#main').replaceChildren(form);
}

async function viewMasters() {
  const kind = state.masterKind || 'DEPARTMENT';
  const data = await api('/api/masters?kind=' + encodeURIComponent(kind));
  const wrap = el('div');
  const sel = el('select');
  ['DEPARTMENT','DESIGNATION','WORK_LOCATION','LEAVE_SCHEME','EMP_STATUS','GENDER'].forEach((k) => sel.append(el('option', { value:k, text:k, selected: k===kind ? 'selected' : null })));
  sel.addEventListener('change', () => { state.masterKind = sel.value; viewMasters(); });
  const name = input({ name:'name', placeholder:'New value' });
  const add = el('button', { class:'btn', type:'button', text:'Add', onclick: async () => {
    try { await api('/api/masters', { method:'POST', body: JSON.stringify({ kind, name: name.value, attribute: kind==='EMP_STATUS' ? 'ACTIVE' : '' }) }); toast('Added'); viewMasters(); }
    catch (e) { toast(e.message); }
  }});
  const table = el('table');
  table.append(el('tr', {}, [el('th', { text:'Name' }), el('th', { text:'Active' }), el('th', { text:'' })]));
  data.masters.forEach((m) => {
    const b = el('button', { class:'btn secondary', type:'button', text: m.active ? 'Deactivate' : 'Activate', onclick: async () => {
      await api('/api/masters/active', { method:'POST', body: JSON.stringify({ kind, name: m.name, active: !m.active }) });
      viewMasters();
    }});
    table.append(el('tr', {}, [el('td', { text: m.label || m.name }), el('td', { text: m.active ? 'Yes' : 'No' }), el('td', {}, [b])]));
  });
  wrap.append(el('div', { class:'card' }, [el('h2', { text:'Masters' }), el('p', { class:'hint', text:'Inactive values stay on old records and are not offered when adding an employee.' }), field('List', sel), el('div', { class:'actions' }, [name, add]), el('div', { class:'table-wrap' }, [table])]));
  $('#main').replaceChildren(wrap);
}

async function viewHeads() {
  const data = await api('/api/heads');
  const form = el('form', { class:'card' });
  const series = el('select', { name:'series' });
  ['E','D','C'].forEach((s) => series.append(el('option', { value:s, text:s })));
  const type = el('select', { name:'headType' });
  ['Fixed','Miscellaneous'].forEach((s) => type.append(el('option', { value:s, text:s })));
  const name = input({ name:'name', required:'required' });
  const onSlip = el('input', { type:'checkbox', name:'onPayslip' });
  onSlip.checked = true;
  series.addEventListener('change', () => { if (series.value === 'C') onSlip.checked = false; });
  form.append(el('h2', { text:'New pay head' }), el('div', { class:'row' }, [field('Series', series), field('Type', type)]), field('Name', name), el('label', {}, [onSlip, ' On payslip']));
  form.append(el('div', { class:'actions' }, [el('button', { class:'btn', type:'submit', text:'Save pay head' })]));
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      const res = await api('/api/heads', { method:'POST', body: JSON.stringify({ series: series.value, headType: type.value, name: name.value, onPayslip: onSlip.checked }) });
      toast(res.message + (res.warnings && res.warnings.length ? ' ' + res.warnings[0] : ''));
      viewHeads();
    } catch (e) { toast(e.message); }
  });
  const table = el('table');
  table.append(el('tr', {}, ['Code','Name','Series','Type','On payslip','Active',''].map((h) => el('th', { text:h }))));
  data.heads.forEach((h) => {
    table.append(el('tr', {}, [
      el('td', { text:h.code }), el('td', { text:h.name }), el('td', { text:h.series }), el('td', { text:h.headType }),
      el('td', { text: h.onPayslip ? 'Yes' : 'No' }), el('td', { text: h.active ? 'Yes' : 'No' }),
      el('td', {}, [el('button', { class:'btn secondary', type:'button', text: h.active?'Deactivate':'Activate', onclick: async () => { await api('/api/heads/active', { method:'POST', body: JSON.stringify({ code:h.code, active:!h.active }) }); viewHeads(); } })])
    ]));
  });
  $('#main').replaceChildren(form, el('div', { class:'card' }, [el('h2', { text:'Pay heads' }), el('p', { class:'hint', text:'Employer (C) heads never print on a salary slip, even if On payslip is ticked.' }), el('div', { class:'table-wrap' }, [table])]));
}

async function viewStructures() {
  const data = await api('/api/structures');
  const box = el('div');
  data.structures.forEach((s) => {
    const card = el('div', { class:'card' });
    card.append(el('h2', { text: s.code + ' — ' + s.name + (s.isDefault ? ' (default)' : '') + (s.active ? '' : ' inactive') }));
    card.append(el('p', { class:'hint', text: (s.employees || 0) + ' employees · ' + (s.description || '') }));
    const ul = el('ul');
    (s.rows || []).forEach((r) => ul.append(el('li', { text: r.code + ' ' + r.name + ' · ' + r.basis + ' ' + (r.value ?? '') })));
    card.append(ul);
    box.append(card);
  });
  const form = el('form', { class:'card' });
  const ctc = input({ name:'ctc', value:'25000' });
  const pf = el('input', { type:'checkbox', name:'pf' }); pf.checked = true;
  const esic = el('input', { type:'checkbox', name:'esic' }); esic.checked = true;
  const out = el('div');
  form.append(el('h2', { text:'Try the standard structure' }), el('div', { class:'row' }, [field('CTC per month', ctc)]), el('label', {}, [pf, ' PF']), el('label', {}, [esic, ' ESIC']));
  form.append(el('div', { class:'actions' }, [el('button', { class:'btn', type:'submit', text:'Calculate' })]), out);
  const std = data.structures.find((s) => s.code === data.defaultCode) || data.structures[0];
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    out.replaceChildren();
    try {
      const res = await api('/api/structures/preview', { method:'POST', body: JSON.stringify({ rows: std.rows, ctc: Number(ctc.value), pfEligible: pf.checked, esicEligible: esic.checked }) });
      const lines = ['Gross ' + res.totals.grossEarnings, 'Deductions ' + res.totals.totalDeductions, 'Net ' + res.totals.netPay, 'Computed CTC ' + res.totals.ctc];
      res.earnings.forEach((e) => lines.push(e.name + ' ' + e.amount));
      (res.warnings || []).forEach((w) => lines.push(w));
      out.replaceChildren(msgBox(res.ok ? 'ok' : 'bad', lines.join(' · ')));
    } catch (e) { out.replaceChildren(msgBox('bad', e.message)); }
  });
  $('#main').replaceChildren(form, box);
}

let empPage = 1, empFilter = 'active', empQ = '';
async function viewEmployees() {
  const data = await api('/api/employees?q=' + encodeURIComponent(empQ) + '&filter=' + empFilter + '&page=' + empPage);
  const wrap = el('div', { class:'card' });
  const q = input({ value: empQ, placeholder:'Search name, ID, mobile, PAN' });
  q.addEventListener('change', () => { empQ = q.value.trim(); empPage = 1; viewEmployees(); });
  const chips = el('div', { class:'chips' });
  [['active','Active'],['exited','Exited'],['all','All']].forEach(([id, label]) => {
    const n = data.counts ? (id === 'active' ? data.counts.active : id === 'exited' ? data.counts.exited : data.counts.total) : '';
    chips.append(el('button', { type:'button', class: empFilter===id?'on':'', text: label + ' ' + (n ?? ''), onclick: () => { empFilter = id; empPage = 1; viewEmployees(); } }));
  });
  const table = el('table');
  table.append(el('tr', {}, ['ID','Name','Department','Status','CTC'].map((h) => el('th', { text:h }))));
  data.items.forEach((e) => {
    const tr = el('tr');
    tr.append(el('td', { text:e.employeeId }), el('td', { text:e.name }), el('td', { text:e.department }), el('td', { text:e.empStatus }), el('td', { class:'num', text:String(e.ctc) }));
    tr.addEventListener('click', () => employeeForm(e.employeeId));
    table.append(tr);
  });
  const pager = el('div', { class:'pager' }, [
    el('button', { class:'btn secondary', type:'button', text:'Previous', onclick: () => { if (empPage>1) { empPage--; viewEmployees(); } } }),
    el('span', { text:'Page ' + data.page + ' · ' + data.total + ' shown in this filter' }),
    el('button', { class:'btn secondary', type:'button', text:'Next', onclick: () => { if (empPage * data.pageSize < data.total) { empPage++; viewEmployees(); } } }),
  ]);
  wrap.append(el('h2', { text:'Employees' }), q, chips, el('div', { class:'actions' }, [
    el('button', { class:'btn', type:'button', text:'Add employee', onclick: () => employeeForm(null) }),
    el('button', { class:'btn secondary', type:'button', text:'Import CSV', onclick: () => importView() }),
    el('button', { class:'btn secondary', type:'button', text:'Add synthetic', onclick: () => syntheticView() }),
  ]), el('div', { class:'table-wrap' }, [table]), pager);
  $('#main').replaceChildren(wrap);
}

async function employeeForm(id) {
  const meta = await api('/api/employees/meta' + (id ? '' : ''));
  let emp = { structureCode: meta.defaultStructure, empStatus:'Probation', pfEligible:true, esicEligible:true, ctc:18000 };
  if (id) emp = (await api('/api/employees/' + encodeURIComponent(id))).employee;
  const opts = await api('/api/employees/meta?' + new URLSearchParams({
    department: emp.department || '', designation: emp.designation || '', location: emp.workLocation || '',
    leave: emp.leaveScheme || '', status: emp.empStatus || '', structure: emp.structureCode || '',
  }));
  const form = el('form', { class:'card' });
  form.append(el('h2', { text: id ? id : 'New employee' }), el('p', { class:'hint', text: id ? 'Employee ID does not change.' : 'An ID is issued when you save.' }));
  const fields = {};
  function selectOf(kind, value) {
    const s = el('select', { name: kind });
    const list = id ? opts.options[kind] : opts.forNew[kind];
    list.forEach((m) => {
      const o = el('option', { value: m.name, text: m.label || m.name });
      if (m.name === value) o.selected = true;
      if (m.offerForNew === false && m.name !== value) o.disabled = true;
      s.append(o);
    });
    return s;
  }
  const spec = [
    ['name','Name', emp.name], ['designation','Designation'], ['department','Department'],
    ['workLocation','Work location'], ['leaveScheme','Leave scheme'], ['empStatus','Status'],
    ['dateOfJoining','Date of joining', emp.dateOfJoining], ['dateOfBirth','Date of birth', emp.dateOfBirth],
    ['dateOfLeaving','Date of leaving', emp.dateOfLeaving], ['mobile','Mobile', emp.mobile],
    ['email','Email', emp.email], ['pan','PAN', emp.pan], ['ctc','CTC per month', emp.ctc],
  ];
  const grid = el('div', { class:'row' });
  spec.forEach(([key, label, val]) => {
    let node;
    if (['designation','department','workLocation','leaveScheme','empStatus'].includes(key)) {
      const kind = { designation:'DESIGNATION', department:'DEPARTMENT', workLocation:'WORK_LOCATION', leaveScheme:'LEAVE_SCHEME', empStatus:'EMP_STATUS' }[key];
      node = selectOf(kind, emp[key]);
    } else node = input({ name:key, value: val == null ? '' : String(val), type: key.startsWith('date') ? 'date' : 'text' });
    fields[key] = node;
    grid.append(field(label, node));
  });
  const struct = el('select', { name:'structureCode' });
  opts.structures.forEach((s) => {
    const o = el('option', { value:s.code, text: s.code + ' ' + (s.label || s.name) });
    if (s.code === emp.structureCode) o.selected = true;
    struct.append(o);
  });
  const pf = el('input', { type:'checkbox' }); pf.checked = !!emp.pfEligible;
  const esic = el('input', { type:'checkbox' }); esic.checked = !!emp.esicEligible;
  const box = el('div');
  form.append(grid, field('Structure', struct), el('label', {}, [pf, ' PF eligible']), el('label', {}, [esic, ' ESIC eligible']), box);
  form.append(el('div', { class:'actions' }, [
    el('button', { class:'btn', type:'submit', text:'Save employee' }),
    el('button', { class:'btn secondary', type:'button', text:'Back', onclick: () => { if (guardLeave()) { state.dirty=false; viewEmployees(); } } }),
  ]));
  setDirty(form);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const body = {
      name: fields.name.value, designation: fields.designation.value, department: fields.department.value,
      workLocation: fields.workLocation.value, leaveScheme: fields.leaveScheme.value, empStatus: fields.empStatus.value,
      dateOfJoining: fields.dateOfJoining.value, dateOfBirth: fields.dateOfBirth.value, dateOfLeaving: fields.dateOfLeaving.value,
      mobile: fields.mobile.value, email: fields.email.value, pan: fields.pan.value, ctc: Number(fields.ctc.value || 0),
      structureCode: struct.value, pfEligible: pf.checked, esicEligible: esic.checked,
      gender: emp.gender || 'Other', aadhaar: emp.aadhaar || '', uan: emp.uan || '', esicIp: emp.esicIp || '',
      bankName: emp.bankName || '', accountNo: emp.accountNo || '', ifsc: emp.ifsc || '',
    };
    try {
      const res = id
        ? await api('/api/employees/' + encodeURIComponent(id), { method:'PUT', body: JSON.stringify(body) })
        : await api('/api/employees', { method:'POST', body: JSON.stringify(body) });
      state.dirty = false;
      toast(res.message);
      viewEmployees();
    } catch (e) {
      const list = (e.data && e.data.errors) || [e.message];
      box.replaceChildren(msgBox('bad', list.join(' ')));
    }
  });
  $('#main').replaceChildren(form);
}

async function syntheticView() {
  const n = input({ type:'number', value:'20', min:'1' });
  const box = el('div');
  const card = el('div', { class:'card' }, [
    el('h2', { text:'Synthetic employees' }),
    el('p', { class:'hint', text:'Invented names, PANs and bank numbers. Nothing here is a real person.' }),
    field('How many', n),
    el('div', { class:'actions' }, [el('button', { class:'btn', type:'button', text:'Create', onclick: async () => {
      let left = Number(n.value) || 0; let made = 0;
      while (left > 0) {
        const take = Math.min(25, left);
        const res = await api('/api/employees/synthetic', { method:'POST', body: JSON.stringify({ count: take }) });
        made += res.inserted; left -= res.inserted;
        box.replaceChildren(msgBox('ok', 'Added ' + made + '…'));
      }
      toast('Added ' + made + ' synthetic employees');
      empPage = 1; viewEmployees();
    } })]),
    box,
  ]);
  $('#main').replaceChildren(card);
}

async function importView() {
  const file = el('input', { type:'file', accept:'.csv,text/csv' });
  const box = el('div');
  let csv = '';
  file.addEventListener('change', async () => { csv = await file.files[0].text(); });
  const card = el('div', { class:'card file' }, [
    el('h2', { text:'Import CSV' }),
    el('p', { class:'hint', text:'Leave Employee ID blank. Dates can be yyyy-mm-dd.' }),
    el('a', { href:'/api/employees/template.csv', text:'Download template' }),
    field('CSV file', file),
    el('div', { class:'actions' }, [
      el('button', { class:'btn secondary', type:'button', text:'Preview', onclick: async () => {
        const res = await api('/api/employees/import/preview', { method:'POST', body: JSON.stringify({ csv }) });
        box.replaceChildren(msgBox(res.blocked ? 'amber' : 'ok', res.message));
      }}),
      el('button', { class:'btn', type:'button', text:'Import', onclick: async () => {
        let startLine = 0, total = 0, more = true;
        while (more) {
          const res = await api('/api/employees/import', { method:'POST', body: JSON.stringify({ csv, startLine }) });
          total += res.inserted; more = !!res.more; startLine = res.nextLine || 0;
          box.replaceChildren(msgBox('ok', 'Imported ' + total + (more ? '…' : '')));
          if (!res.inserted) break;
        }
        toast('Imported ' + total + ' employees');
        viewEmployees();
      }}),
    ]),
    box,
  ]);
  $('#main').replaceChildren(card);
}

async function viewPayroll() {
  const runs = await api('/api/runs');
  const card = el('div', { class:'card' });
  const month = el('select');
  const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  months.forEach((name, i) => { const o = el('option', { value:String(i+1), text:name }); if (i+1===state.month) o.selected = true; month.append(o); });
  const year = input({ type:'number', value:String(state.year) });
  const days = el('select');
  [30,31,28,29].forEach((d) => days.append(el('option', { value:String(d), text:String(d) })));
  function presetDays() {
    const m = Number(month.value), y = Number(year.value);
    const dim = new Date(y, m, 0).getDate();
    days.value = String([30,31,28,29].includes(dim) ? dim : 30);
  }
  month.addEventListener('change', () => { state.month = Number(month.value); localStorage.setItem('dp-month', state.month); presetDays(); });
  year.addEventListener('change', () => { state.year = Number(year.value); localStorage.setItem('dp-year', state.year); presetDays(); });
  presetDays();
  const err = el('div', { id:'setup-errors' });
  card.append(el('h2', { text:'Monthly payroll' }), el('div', { class:'row' }, [field('Month', month), field('Year', year), field('Days in month', days)]), err);
  card.append(el('div', { class:'actions' }, [el('button', { class:'btn', type:'button', text:'Generate / regenerate', onclick: () => generate(month, year, days, err) })]));
  const list = el('div', { class:'table-wrap' });
  const table = el('table');
  table.append(el('tr', {}, ['Period','Status','Employees','Gross','Net payable',''].map((h) => el('th', { text:h }))));
  runs.runs.forEach((r) => {
    table.append(el('tr', {}, [
      el('td', { text:r.period }), el('td', { text:r.status }), el('td', { class:'num', text:String(r.employees) }),
      el('td', { class:'num', text:String(r.gross) }), el('td', { class:'num', text:String(r.netPayable) }),
      el('td', {}, [el('button', { class:'btn secondary', type:'button', text:'Open', onclick: () => openRun(r.runId) })]),
    ]));
  });
  list.append(table);
  $('#main').replaceChildren(card, el('div', { class:'card' }, [el('h2', { text:'Runs' }), el('p', { class:'hint', text:'Gross on this list is the sum of the month lines, the same figure as the grid.' }), list]));
}

async function generate(month, year, days, err) {
  err.replaceChildren();
  const runs = await api('/api/runs');
  const id = 'RUN-' + year.value + '-' + String(month.value).padStart(2, '0');
  const existing = runs.runs.find((r) => r.runId === id);
  let regenerate = false;
  if (existing && existing.status === 'Finalized') { err.replaceChildren(msgBox('bad', 'This month is finalized. Reopen it before generating again.')); return; }
  if (existing && existing.employees) {
    if (!confirm('Regenerate ' + existing.period + '? Payable days and hold reset. Miscellaneous items are kept.')) return;
    regenerate = true;
  } else if (!confirm('Generate ' + month.options[month.selectedIndex].text + ' ' + year.value + ' on a ' + days.value + '-day month?')) return;
  try {
    const opened = await api('/api/runs', { method:'POST', body: JSON.stringify({ month: Number(month.value), year: Number(year.value), days: Number(days.value), regenerate }) });
    err.replaceChildren();
    let pending = opened.pending, last = opened;
    while (pending > 0) {
      last = await api('/api/runs/' + opened.runId + '/compute', { method:'POST', body:'{}' });
      pending = last.pending;
      toast(last.message);
    }
    toast(last.message || opened.message);
    openRun(opened.runId);
  } catch (e) {
    const errors = (e.data && e.data.errors) || [e.message];
    err.replaceChildren(msgBox('bad', 'Payroll setup needs fixing. ' + errors.join(' ')));
  }
}

async function openRun(runId, page=1) {
  const data = await api('/api/runs/' + encodeURIComponent(runId) + '?page=' + page);
  const run = data.run;
  const card = el('div', { class:'card' });
  card.append(el('h2', { text: run.period + ' · ' + run.status }));
  card.append(el('p', { text: run.employees + ' employees · gross ' + run.gross + ' · deductions ' + run.deductions + ' · net payable ' + run.netPayable + (run.errors ? ' · ' + run.errors + ' with errors' : '') }));
  if (run.status !== 'Finalized') {
    card.append(el('p', { class:'hint', text:'Bank, register, PF and ESIC files are made only from a finalized month.' }));
  }
  const edits = new Map();
  const table = el('table');
  table.append(el('tr', {}, ['Employee','Status','CTC','Days','Hold','Gross','Deductions','Net','',''].map((h) => el('th', { text:h }))));
  data.lines.forEach((l) => {
    const days = input({ type:'number', value:String(l.payableDays), step:'0.5', min:'0' });
    const hold = input({ type:'number', value:String(l.hold), min:'0' });
    days.style.width = '80px'; hold.style.width = '90px';
    if (run.status === 'Finalized') { days.disabled = true; hold.disabled = true; }
    const mark = () => edits.set(l.employeeId, { employeeId: l.employeeId, payableDays: Number(days.value), hold: Number(hold.value), extras: l.extras });
    days.addEventListener('input', () => { state.dirty = true; mark(); });
    hold.addEventListener('input', () => { state.dirty = true; mark(); });
    const tr = el('tr', { class: l.errors ? 'bad' : (l.warnings ? 'warn' : '') });
    tr.append(
      el('td', { text: l.name + ' · ' + l.employeeId }),
      el('td', { text: l.empStatus || '' }),
      el('td', { class:'num', text: String(l.ctc) }),
      el('td', {}, [days]), el('td', {}, [hold]),
      el('td', { class:'num', text:String(l.gross) }),
      el('td', { class:'num', text:String(l.deductions) }),
      el('td', { class:'num', text:String(l.netPayable) }),
      el('td', {}, [el('button', { class:'btn secondary', type:'button', text:'Slip', onclick: () => showSlip(runId, l.employeeId) })]),
      el('td', {}, [el('button', { class:'btn secondary', type:'button', text:'Misc (' + (l.extras||[]).length + ')', onclick: () => miscDialog(runId, l, data.miscHeads) })]),
    );
    if (l.errors || l.warnings) tr.title = l.errors || l.warnings;
    table.append(tr);
  });
  const actions = [];
  let slipPanel = null;
  let sendBtn = null;
  if (run.status !== 'Finalized') {
    actions.push(el('button', { class:'btn', type:'button', text:'Save & recalculate', onclick: async () => {
      if (!edits.size) { toast('Nothing to save.'); return; }
      const res = await api('/api/runs/' + runId + '/lines', { method:'PUT', body: JSON.stringify({ lines: [...edits.values()] }) });
      state.dirty = false; toast(res.message); openRun(runId, page);
    }}));
    actions.push(el('button', { class:'btn', type:'button', text:'Finalize month', onclick: async () => {
      if (!confirm('Finalize ' + run.period + '? Figures freeze.')) return;
      if (!confirm('Finalize now? This is the second confirmation.')) return;
      try { const res = await api('/api/runs/' + runId + '/finalize', { method:'POST', body:'{}' }); toast(res.message); openRun(runId, page); }
      catch (e) { toast(e.message); }
    }}));
  } else {
    actions.push(el('button', { class:'btn warn', type:'button', text:'Reopen', onclick: async () => {
      const phrase = prompt('Type REOPEN to unlock this month.');
      if (phrase == null) return;
      try { const res = await api('/api/runs/' + runId + '/reopen', { method:'POST', body: JSON.stringify({ phrase }) }); toast(res.message); openRun(runId, page); }
      catch (e) { toast(e.message); }
    }}));
    slipPanel = el('div');
    sendBtn = el('button', { class:'btn', type:'button', text:'Send by email', disabled:'disabled' });
    sendBtn.addEventListener('click', async () => {
      try {
        const res = await api('/api/runs/' + runId + '/emails', { method:'POST', body:'{}' });
        toast(res.message);
        pollPayslips(runId, slipPanel, sendBtn);
      } catch (e) { toast(e.message); }
    });
    actions.push(el('button', { class:'btn', type:'button', text:'Generate payslips', onclick: async () => {
      try {
        const res = await api('/api/runs/' + runId + '/payslips', { method:'POST', body:'{}' });
        toast(res.message);
        pollPayslips(runId, slipPanel, sendBtn);
      } catch (e) { toast(e.message); }
    }}));
    actions.push(sendBtn);
    actions.push(el('button', { class:'btn secondary', type:'button', text:'Retry failed', onclick: async () => {
      try {
        const gen = await api('/api/runs/' + runId + '/payslips/retry', { method:'POST', body:'{}' });
        toast(gen.message);
        const mail = await api('/api/runs/' + runId + '/emails/retry', { method:'POST', body:'{}' }).catch((e) => ({ message: e.message }));
        if (mail && mail.message && mail.message !== gen.message) toast(mail.message);
        pollPayslips(runId, slipPanel, sendBtn);
      } catch (e) { toast(e.message); }
    }}));
    actions.push(el('button', { class:'btn secondary', type:'button', text:'GitHub Actions fallback', onclick: () => jobForm(runId) }));
  }
  actions.push(el('button', { class:'btn secondary', type:'button', text:'Back to runs', onclick: () => { if (guardLeave()) { state.dirty=false; viewPayroll(); } } }));
  card.append(el('div', { class:'table-wrap' }, [el('p', { class:'hint', text:'Swipe sideways if a column is off the screen.' }), table]));
  card.append(el('div', { class:'pager' }, [
    el('button', { class:'btn secondary', type:'button', text:'Previous', onclick: () => { if (page>1) openRun(runId, page-1); } }),
    el('span', { text:'Page ' + page }),
    el('button', { class:'btn secondary', type:'button', text:'Next', onclick: () => { if (page * data.pageSize < data.total) openRun(runId, page+1); } }),
  ]));
  card.append(el('div', { class:'actions' }, actions));
  if (slipPanel) {
    card.append(slipPanel);
    pollPayslips(runId, slipPanel, sendBtn);
  }
  $('#main').replaceChildren(card);
}

async function miscDialog(runId, line, heads) {
  if (!heads.length) { alert('No miscellaneous pay heads yet. Create one under Pay heads, type Miscellaneous.'); return; }
  const form = el('form', { class:'card' });
  form.append(el('h2', { text:'Miscellaneous · ' + line.employeeId }));
  const inputs = {};
  heads.forEach((h) => {
    const cur = (line.extras || []).find((e) => e.code === h.code);
    const i = input({ type:'number', min:'0', value: cur ? String(cur.amount) : '' });
    inputs[h.code] = i;
    form.append(field(h.code + ' ' + h.name, i));
  });
  form.append(el('p', { class:'hint', text:'At 0 payable days these amounts are not paid.' }));
  form.append(el('div', { class:'actions' }, [el('button', { class:'btn', type:'submit', text:'Save items' })]));
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const extras = heads.map((h) => ({ code: h.code, amount: inputs[h.code].value })).filter((x) => x.amount !== '');
    const res = await api('/api/runs/' + runId + '/lines', { method:'PUT', body: JSON.stringify({ lines: [{ employeeId: line.employeeId, extras }] }) });
    toast(res.message); openRun(runId);
  });
  $('#main').replaceChildren(form);
}

async function showSlip(runId, employeeId) {
  const data = await api('/api/runs/' + encodeURIComponent(runId) + '/slip/' + encodeURIComponent(employeeId));
  const s = data.slip;
  const card = el('div', { class:'slip card' });
  if (s.draft) card.append(el('div', { class:'draft-mark', text:'DRAFT' }));
  card.append(el('h2', { text: (s.company && s.company.name) || '', style:'text-align:center;color:#1f3a5f' }));
  card.append(el('p', { class:'hint', text: (s.company && s.company.address) || '', style:'text-align:center' }));
  card.append(el('h3', { text: s.title }));
  const info = el('div', { class:'row' });
  const left = el('div'); const right = el('div');
  [['Employee ID', s.employee.employeeId],['Name', s.employee.name],['Designation', s.employee.designation],['Department', s.employee.department],['Date of joining', s.employee.dateOfJoining],['Location', s.employee.location]].forEach(([k,v]) => left.append(el('div', { text: k + ': ' + (v || '') })));
  [['PAN', s.employee.pan],['UAN', s.employee.uan],['ESIC IP No.', s.employee.esicIp],['Bank', s.employee.bankName],['Account', s.employee.accountMasked],['Paid days', s.payableDays + ' / ' + s.totalDays]].forEach(([k,v]) => right.append(el('div', { text: k + ': ' + (v || '') })));
  info.append(left, right);
  const table = el('table');
  table.append(el('tr', {}, ['Earnings','Amount','Deductions','Amount'].map((h) => el('th', { text:h }))));
  const n = Math.max(s.earnings.length, s.deductions.length, 1);
  for (let i = 0; i < n; i++) {
    const a = s.earnings[i], b = s.deductions[i];
    table.append(el('tr', {}, [el('td', { text: a ? a.name : '' }), el('td', { class:'num', text: a ? String(a.amount) : '' }), el('td', { text: b ? b.name : '' }), el('td', { class:'num', text: b ? String(b.amount) : '' })]));
  }
  table.append(el('tr', {}, [el('td', { text:'Gross earnings' }), el('td', { class:'num', text:String(s.totals.grossEarnings) }), el('td', { text:'Total deductions' }), el('td', { class:'num', text:String(s.totals.totalDeductions) })]));
  card.append(info, el('div', { class:'table-wrap' }, [table]));
  card.append(el('div', { class:'net' }, [el('span', { text: s.netLabel }), el('b', { text: 'Rs ' + s.money.netPayable })]));
  card.append(el('p', { text: s.words }));
  if (s.ytd) card.append(el('p', { class:'hint', text: 'Year-to-date ' + s.ytd.label + ': net pay Rs ' + s.ytd.net + '. ' + (s.ytd.note || '') }));
  card.append(el('div', { class:'actions' }, [el('button', { class:'btn secondary', type:'button', text:'Back', onclick: () => openRun(runId) })]));
  $('#main').replaceChildren(card);
}

let payslipPoll = 0;
async function pollPayslips(runId, panel, sendBtn) {
  clearTimeout(payslipPoll);
  try {
    const s = await api('/api/runs/' + encodeURIComponent(runId) + '/payslips');
    const g = s.generate || {};
    const em = s.email || {};
    const kids = [
      el('p', { text: (g.uploaded || 0) + ' of ' + (g.total || 0) + ' uploaded. Failed ' + (g.failed || 0) + '.' }),
    ];
    if (s.confirmed) kids.push(msgBox('ok', s.confirmed));
    if (s.chainFailures) kids.push(msgBox('bad', 'Chain errors: ' + s.chainFailures + '. The worker log says payslip chain failed. Slots are released so the job can continue.'));
    kids.push(el('p', { class:'hint', text: 'Email: queued ' + (em.queued || 0) + ', sent ' + (em.sent || 0) + ', failed ' + (em.failed || 0) + ', deferred ' + (em.deferred || 0) + '.' }));
    panel.replaceChildren(...kids);
    if (sendBtn) sendBtn.disabled = !s.canEmail;
    const busy = (g.pending || 0) + (g.working || 0) + (em.queued || 0) > 0;
    if (busy) payslipPoll = setTimeout(() => pollPayslips(runId, panel, sendBtn), 2000);
    else if ((em.deferred || 0) > 0) payslipPoll = setTimeout(() => pollPayslips(runId, panel, sendBtn), 30000);
  } catch (e) {
    panel.replaceChildren(el('p', { class:'hint', text: e.message }));
  }
}

async function jobForm(runId) {
  const send = el('input', { type:'checkbox' });
  const limit = input({ type:'number', placeholder:'blank = everyone' });
  const override = input({ placeholder:'ignored while email mode is test' });
  const shards = input({ type:'number', value:'4', min:'1', max:'25' });
  const box = el('div');
  const card = el('div', { class:'card' }, [
    el('h2', { text:'GitHub Actions fallback' }),
    el('p', { class:'hint', text:'Optional. The Generate payslips and Send by email buttons run inside Cloudflare. Use this only if that pipeline is unavailable. In test mode every recipient is replaced and the lifetime cap still applies.' }),
    el('label', {}, [send, ' Send email']),
    field('Limit (optional)', limit),
    field('Recipient override (production only)', override),
    field('Shards (1–25)', shards),
    el('div', { class:'actions' }, [el('button', { class:'btn', type:'button', text:'Start job', onclick: async () => {
      const res = await api('/api/runs/' + runId + '/jobs', { method:'POST', body: JSON.stringify({
        sendEmail: send.checked, limit: limit.value ? Number(limit.value) : null,
        testOverride: override.value, shards: Number(shards.value) || 4, dispatch: true, dispatcher: 'github',
      }) });
      toast(res.message);
      if (res.runnerToken) box.replaceChildren(msgBox('amber', 'Workflow was not started (' + (res.dispatchError || 'dispatch skipped') + '). Runner token (copy now): ' + res.runnerToken));
      state.jobId = res.jobId; state.view = 'job'; viewJob();
    } })]),
    box,
  ]);
  $('#main').replaceChildren(card);
}

async function viewJob() {
  if (!state.jobId) { $('#main').replaceChildren(el('div', { class:'card' }, [el('p', { text:'Open a finalized month and start a slip job.' })])); return; }
  const data = await api('/api/jobs/' + encodeURIComponent(state.jobId));
  const items = await api('/api/jobs/' + encodeURIComponent(state.jobId) + '/items');
  const counts = data.runCounts || {};
  const bits = Object.entries(counts).map(([k, v]) => k + ' ' + v).join(' · ') || 'no items yet';
  const card = el('div', { class:'card' });
  card.append(el('h2', { text:'Slip job ' + state.jobId }));
  card.append(el('p', { text: bits }));
  if (data.job.dispatchError) card.append(msgBox('amber', data.job.dispatchError));
  const metrics = (data.metrics || []).map((m) => 'shard ' + m.shard + ': render ' + m.renderMs + ' ms for ' + m.renderCount + ', upload ' + m.uploadMs + ' ms, email ' + m.emailMs + ' ms').join(' | ');
  if (metrics) card.append(el('p', { class:'hint', text: metrics }));
  const table = el('table');
  table.append(el('tr', {}, ['Employee','Status','Attempts','Drive file','Error'].map((h) => el('th', { text:h }))));
  items.items.forEach((it) => table.append(el('tr', {}, [
    el('td', { text: it.employee_id }), el('td', { text: it.status }), el('td', { text: String(it.attempts) }),
    el('td', { text: it.drive_file_id || '' }), el('td', { text: it.last_error || '' }),
  ])));
  const logs = el('div');
  (data.logs || []).slice(0, 12).forEach((l) => logs.append(el('div', { class:'hint', text: l.at + ' ' + l.message })));
  card.append(el('div', { class:'table-wrap' }, [table]), logs);
  card.append(el('div', { class:'actions' }, [
    el('a', { href:'/api/jobs/' + encodeURIComponent(state.jobId) + '/export.csv', text:'Download CSV' }),
    el('button', { class:'btn secondary', type:'button', text:'Refresh', onclick: () => viewJob() }),
    el('button', { class:'btn', type:'button', text:'Retry failed / pending', onclick: async () => {
      const res = await api('/api/jobs/' + state.jobId + '/retry', { method:'POST', body:'{}' });
      toast(res.message); viewJob();
    }}),
  ]));
  $('#main').replaceChildren(card);
  clearTimeout(viewJob._t);
  viewJob._t = setTimeout(() => { if (state.view === 'job') viewJob(); }, 2500);
}

async function viewEmail() {
  const s = await api('/api/settings/email');
  const mode = el('select');
  [['test','Test'],['production','Production']].forEach(([v, t]) => { const o = el('option', { value:v, text:t }); if (v===s.mode) o.selected = true; mode.append(o); });
  const phrase = input({ placeholder: s.productionPhrase });
  const cap = input({ type:'number', value:String(s.cap) });
  const daily = input({ type:'number', value:String(s.dailyLimit || 500), min:'1', max:'2000' });
  const mins = input({ type:'number', value:'60', min:'1' });
  const me = await api('/api/me');
  mins.value = String(me.sessionMinutes);
  const card = el('form', { class:'card' });
  card.append(el('h2', { text:'Email and session' }));
  card.append(el('p', { text:'Test inbox: ' + s.testEmail + '. Sent ' + s.sent + ' of cap ' + s.cap + '.' }));
  card.append(el('p', { class:'hint', text: s.note }));
  card.append(field('Mode', mode), field('Confirmation phrase', phrase), field('Test email cap (lifetime)', cap), field('Daily send limit', daily), field('Session minutes (1 or more)', mins));
  card.append(el('div', { class:'actions' }, [el('button', { class:'btn', type:'submit', text:'Save' })]));
  card.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      const res = await api('/api/settings/email', { method:'PUT', body: JSON.stringify({ mode: mode.value, phrase: phrase.value, cap: Number(cap.value), dailyLimit: Number(daily.value), minutes: Number(mins.value) }) });
      toast('Saved. Mode is ' + res.mode + '.');
      boot();
    } catch (e) { toast(e.message); }
  });
  $('#main').replaceChildren(card);
}

api('/api/me').then(() => { $('#login').hidden = true; $('#app').hidden = false; boot(); }).catch(() => {});
</script>
</body>
</html>`;
}
