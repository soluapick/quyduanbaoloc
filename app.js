'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const vnd = n => Number(n).toLocaleString('vi-VN') + ' ₫';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const STORES = ['projects', 'entries', 'images'];
let db, current = null, query = '', urls = [];

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('sodat', 1);
  r.onupgradeneeded = () => STORES.forEach(s => r.result.createObjectStore(s, { keyPath: 'id' }));
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const all = s => new Promise((ok, no) => {
  const r = db.transaction(s).objectStore(s).getAll();
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const write = fn => new Promise((ok, no) => {
  const t = db.transaction(STORES, 'readwrite');
  t.oncomplete = ok; t.onabort = t.onerror = () => no(t.error);
  fn(s => t.objectStore(s));
});
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t.timer); t.timer = setTimeout(() => t.classList.remove('show'), 3000); };
const imgUrl = i => { const u = URL.createObjectURL(new Blob([i.data], { type: i.type })); urls.push(u); return u; };
// type 'thu' = tiền thu về, còn lại là tiền góp
const ME = 'Thắng BL';
// type: 'gop' (tôi góp), 'nhan' (người khác góp cho tôi), 'thu', 'hd'
const sum = (a, type = 'gop') => a.reduce((n, e) => n + ((e.type || 'gop') === type ? e.amount : 0), 0);
const signed = n => (n > 0 ? '+\u00a0' : n < 0 ? '-\u00a0' : '') + vnd(Math.abs(n));
const bar = (mine, group) => group > 0 ? `<div class="ratio"><i style="width:${Math.min(100, mine / group * 100).toFixed(2)}%"></i></div>` : '';
let shown = null; // trang đang hiển thị, chỉ chạy hiệu ứng khi đổi trang
function animate() {
  const page = current || '';
  if (page === shown) return document.body.classList.remove('enter');
  document.body.classList.remove('enter', 'forward', 'back');
  void document.body.offsetWidth;
  document.body.classList.add('enter', ...(shown === null ? [] : [page ? 'forward' : 'back']));
  shown = page;
  document.querySelectorAll('.card').forEach((c, n) => c.style.animationDelay = Math.min(n, 8) * 60 + 'ms');
  const el = $('header .total');
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const text = el.textContent, end = Number(text.replace(/\D/g, '')), t0 = performance.now();
  const step = t => { const k = Math.max(0, Math.min(1, (t - t0) / 700)); el.textContent = k < 1 ? vnd(Math.round(end * (1 - (1 - k) ** 3))) : text; if (k < 1 && el.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
// vai: 'gop' = người góp, 'nhan' = người nhận
const who = (n, vai = 'gop') => n ? `<span class="who ${vai}">${esc(n)}</span>` : '';
const pin = place => place ? `<span class="place"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#e5483f" d="M12 2a7.5 7.5 0 0 0-7.500 7.500c0 5.300 7.500 12.500 7.500 12.500s7.500-7.200 7.500-12.500A7.500 7.500 0 0 0 12 2z"/><circle cx="12" cy="9.5" r="2.800" fill="#fff"/></svg>${esc(place)}</span>` : '';
// Chỉ nhận link https; không có link thì tìm theo tên vị trí
const mapUrl = p => String(p.map || '').match(/https:\/\/[^\s"'<>]+/)?.[0] || (p.place ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.place) : '');
const mapLink = p => mapUrl(p) ? `<a class="maplink" href="${esc(mapUrl(p))}" target="_blank" rel="noopener noreferrer">${pin(p.place || 'Xem bản đồ')}<span aria-hidden="true">↗</span></a>` : '';
// Biểu tượng chọn theo tên nhãn
const ICONS = {
  doc: '<path d="M6 2h8l5 5v15H6z M14 2v5h5 M9 12h7 M9 16h7"/>',
  info: '<circle cx="12" cy="12" r="9.500"/><path d="M12 11v6 M12 7.500v.100"/>',
  plan: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15"/>',
  area: '<path d="M3 17L17 3l4 4L7 21z M7 13l2 2 M10 10l2 2 M13 7l2 2"/>',
  law: '<path d="M12 3v18 M7 21h10 M4 7h16 M4 7l-2.500 6h5z M20 7l-2.500 6h5z"/>'
};
const icon = title => {
  const t = String(title).normalize('NFC').toLowerCase();
  const k = /giấy|sổ|hợp đồng|chứng/.test(t) ? 'doc' : /quy hoạch|bản đồ|sơ đồ/.test(t) ? 'plan' : /diện tích|kích thước/.test(t) ? 'area' : /pháp/.test(t) ? 'law' : 'info';
  return `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;
};
const infos = p => Array.isArray(p.infos) ? p.infos : [];
const chips = (p, add) => infos(p).map((x, n) => `<button type="button" class="chip" data-info="${n}" data-p="${esc(p.id)}">${icon(x.title)}${esc(x.title)}</button>`).join('') + (add ? `<button type="button" class="chip add" data-info="new" data-p="${esc(p.id)}">＋ Nhãn</button>` : '');
const bindChips = projects => document.querySelectorAll('.chip[data-info]').forEach(b => b.onclick = ev => {
  ev.stopPropagation();
  const p = projects.find(x => x.id === b.dataset.p);
  b.dataset.info === 'new' ? infoForm(p) : infoPopup(p, Number(b.dataset.info));
});
async function saveInfos(p, list) { await write(s => s('projects').put({ ...p, infos: list, updatedAt: Date.now() })); }
async function infoPopup(p, n) {
  const x = infos(p)[n];
  const imgs = x.id ? (await all('images')).filter(i => i.entryId === x.id) : [];
  sheet(icon(x.title) + esc(x.title), `<p class="infotext">${esc(x.text) || 'Chưa có nội dung.'}</p><div class="thumbs" id="infoimgs"></div><button type="button" class="primary" id="editinfo">Sửa nhãn</button>`);
  const list = imgs.map(imgUrl);
  list.forEach((u, k) => { const d = document.createElement('div'); d.className = 'thumb'; d.innerHTML = `<img src="${u}" alt="Ảnh đính kèm ${k + 1}">`; d.onclick = () => viewer(list, k); $('#infoimgs').append(d); });
  $('#editinfo').onclick = () => infoForm(p, n);
}
// Chọn nhiều ảnh trong form nhãn
function photoPicker(existing) {
  const state = { keep: [...existing], added: [], busy: false };
  const draw = () => {
    $('#picked').innerHTML = '';
    [...state.keep, ...state.added].forEach(i => {
      const d = document.createElement('div'); d.className = 'thumb';
      d.innerHTML = `<img src="${imgUrl(i)}" alt="Ảnh đã chọn"><button type="button" aria-label="Bỏ ảnh">×</button>`;
      d.querySelector('button').onclick = () => { state.keep = state.keep.filter(x => x !== i); state.added = state.added.filter(x => x !== i); draw(); };
      $('#picked').append(d);
    });
  };
  draw();
  $('#files').onchange = async ev => {
    const btn = $('#sheet .primary'); state.busy = true; btn.disabled = true;
    for (const file of ev.target.files) {
      try { state.added.push(await compress(file)); draw(); } catch { toast('Không đọc được ảnh ' + file.name); }
    }
    ev.target.value = ''; state.busy = false; btn.disabled = false;
  };
  // ghi thay đổi ảnh trong cùng giao dịch dữ liệu với bản ghi chủ
  state.save = (s, owner) => {
    existing.filter(i => !state.keep.includes(i)).forEach(i => s('images').delete(i.id));
    state.added.forEach(i => s('images').put({ ...i, id: uid(), entryId: owner }));
  };
  return state;
}
async function infoForm(p, n) {
  const old = n === undefined ? null : infos(p)[n];
  const id = old?.id || uid();
  const existing = old?.id ? (await all('images')).filter(i => i.entryId === id) : [];
  sheet(old ? 'Sửa nhãn' : 'Nhãn mới', `<form>${field('Tên nhãn', 'title', old ? old.title : '', 'required maxlength="30" list="goiy" placeholder="Giấy tờ"')}<datalist id="goiy"><option value="Giấy tờ"><option value="Thông tin"><option value="Pháp lý"><option value="Quy hoạch"><option value="Diện tích"></datalist><label>Nội dung<textarea name="text" rows="6">${esc(old ? old.text : '')}</textarea></label><label>Hình ảnh đính kèm (chọn được nhiều ảnh)<input type="file" id="files" accept="image/*" multiple></label><div class="thumbs" id="picked"></div>${actions(old)}</form>`);
  const photos = photoPicker(existing);
  onSave(async f => {
    if (photos.busy) throw new Error('ảnh đang xử lý');
    const list = [...infos(p)], item = { id, title: f.title.trim() || 'Thông tin', text: f.text };
    old ? list[n] = item : list.push(item);
    await write(s => { s('projects').put({ ...p, infos: list, updatedAt: Date.now() }); photos.save(s, id); });
    navigator.storage?.persist?.();
  });
  if (old) $('#del').onclick = async () => {
    if (!confirm('Xóa nhãn này và ảnh đính kèm?')) return;
    await write(s => { s('projects').put({ ...p, infos: infos(p).filter((_, i) => i !== n), updatedAt: Date.now() }); existing.forEach(i => s('images').delete(i.id)); });
    $('#sheet').close(); await render(); toast('Đã xóa nhãn');
  };
}
const dmy = d => d ? esc(d.split('-').reverse().join('/')) : '';
const money = v => { const d = String(v ?? '').replace(/\D/g, '').slice(0, 15); return d ? Number(d).toLocaleString('vi-VN') : ''; };
const share = (mine, group) => group > 0 ? (mine / group * 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + '%' : 'chưa nhập';
const stats = (es, p) => {
  const out = sum(es), back = sum(es, 'thu'), got = sum(es, 'nhan'), owner = p?.role === 'chu';
  const group = p?.groupTotal || (owner ? out + got : 0);
  const people = new Map();
  es.filter(e => e.type === 'nhan').forEach(e => people.set(e.holder, (people.get(e.holder) || 0) + e.amount));
  const tile = (label, value) => `<div><span>${label}</span><b>${value}</b></div>`;
  const rows = p && people.size ? `<ul class="people">${[...people].map(([n, v]) => `<li>${who(n)}<b>${vnd(v)}</b><i>${share(v, group)}</i></li>`).join('')}</ul>` : '';
  return `<div class="tiles">${owner || got ? tile('Nhận góp', vnd(got)) : ''}${tile('Đã thu về', vnd(back))}${tile('Thu − góp', signed(back - out))}${p ? tile('Vốn cả nhóm', group ? vnd(group) : 'chưa nhập') + tile('Tỷ lệ của tôi', share(out, group)) : ''}</div>` + rows;
};

async function render() {
  const [projects, entries, images] = await Promise.all(STORES.map(all));
  urls.forEach(URL.revokeObjectURL); urls = [];
  const p = projects.find(x => x.id === current);
  const view = $('#view'), top = $('#top');
  if (!p) {
    current = null;
    top.innerHTML = `<div><div class="bar"><h1>Sổ Đất</h1><button id="backup">Sao lưu</button></div><small>Tổng vốn ${ME} đã góp</small><div class="totalrow"><div class="total">${vnd(sum(entries))}</div><button id="detail">Chi tiết</button></div><small>${projects.length} dự án</small>${stats(entries)}</div>`;
    view.innerHTML = `<input class="wide" id="q" type="search" placeholder="Tìm dự án, vị trí, người nhận" value="${esc(query)}"><div class="wide" id="list" style="display:contents"></div>`;
    const list = () => {
      const found = projects.filter(x => `${x.name} ${x.place} ${x.holder}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => b.updatedAt - a.updatedAt);
      $('#list').innerHTML = found.map(x => { const es = entries.filter(e => e.projectId === x.id); const group = x.groupTotal || (x.role === 'chu' ? sum(es) + sum(es, 'nhan') : 0); return `<article class="card tap${x.role === 'chu' ? ' chu' : ''}" data-id="${esc(x.id)}"><div class="title"><h3><small class="tag">${x.role === 'chu' ? 'Đứng chính' : 'Góp vốn'}</small>${esc(x.name)}</h3><time>${dmy(x.date || es.map(e => e.date).sort()[0])}</time></div><div class="chips">${mapLink(x)}${chips(x)}</div><p class="roles">${x.role === 'chu' ? who(ME, 'nhan') + ' đứng chính' : who(ME) + ' góp cho ' + (who(x.holder, 'nhan') || 'người khác')}</p><div class="amount"><span>Đã góp</span><p class="money">${vnd(sum(es))}</p></div>${x.role === 'chu' ? `<div class="amount"><span>Nhận góp</span><p class="money">${vnd(sum(es, 'nhan'))}</p></div>` : ''}${bar(sum(es), group)}<div class="facts"><div><span>Lần góp</span><b>${es.filter(e => (e.type || 'gop') === 'gop').length}</b></div><div><span>Tỷ lệ</span><b>${share(sum(es), group)}</b></div><div><span>Thu − góp</span><b>${signed(sum(es, 'thu') - sum(es))}</b></div></div></article>`; }).join('') || '<p class="wide mute">Chưa có dự án. Bấm ＋ để thêm.</p>';
      document.querySelectorAll('.maplink').forEach(a => a.onclick = ev => ev.stopPropagation());
      bindChips(projects);
      document.querySelectorAll('[data-id]').forEach(c => c.onclick = () => { current = c.dataset.id; render(); scrollTo(0, 0); });
    };
    list();
    $('#q').oninput = e => { query = e.target.value; list(); };
    $('#backup').onclick = backupSheet;
    $('#detail').onclick = () => detailSheet(projects, entries);
  } else {
    const es = entries.filter(e => e.projectId === p.id).sort((a, b) => b.date.localeCompare(a.date));
    top.innerHTML = `<div><div class="bar"><button id="back">‹ Quay lại</button><button id="edit">Sửa dự án</button></div><h1>${esc(p.name)}</h1><small>${[p.role === 'chu' ? who(ME, 'nhan') + ' đứng chính' : p.holder ? 'Người nhận: ' + who(p.holder, 'nhan') : ''].filter(Boolean).join(' · ')}</small><div class="chips">${mapLink(p)}${chips(p, true)}</div><small>${ME} đã góp</small><div class="total">${vnd(sum(es))}</div>${stats(es, p)}${bar(sum(es), p.groupTotal || (p.role === 'chu' ? sum(es) + sum(es, 'nhan') : 0))}</div>`;
    view.innerHTML = (p.note ? `<p class="wide mute">${esc(p.note)}</p>` : '') + (es.map(e => `<article class="card entry e-${['nhan', 'thu', 'hd'].includes(e.type) ? e.type : 'gop'}" data-e="${esc(e.id)}"><div class="bar"><div><p class="kind">${e.type === 'hd' ? 'Hợp đồng' : e.type === 'thu' ? 'Thu về' : e.type === 'nhan' ? 'Nhận góp' : 'Góp vốn'}</p><p class="mute">${dmy(e.date)}</p></div><button data-edit>Sửa</button></div><p class="money">${e.type === 'hd' ? esc(e.title || 'Hợp đồng') : vnd(e.amount)}</p><p class="roles">${e.type === 'nhan' ? (who(e.holder) || 'Người khác') + ' → ' + who(ME, 'nhan') : e.type === 'thu' ? (who(e.holder) || 'Người chuyển') + ' → ' + who(ME, 'nhan') : e.type === 'hd' ? who(e.holder, 'nhan') : who(ME) + ' → ' + (who(e.holder || p.holder, 'nhan') || 'dự án')}</p><p class="mute">${esc(e.note)}</p><div class="thumbs"></div></article>`).join('') || '<p class="wide mute">Chưa có giao dịch nào. Bấm ＋ để thêm.</p>');
    es.forEach(e => {
      const card = view.querySelector(`[data-e="${CSS.escape(e.id)}"]`);
      const imgs = images.filter(i => i.entryId === e.id), list = imgs.map(imgUrl);
      list.forEach((u, n) => { const d = document.createElement('div'); d.className = 'thumb'; d.innerHTML = `<img src="${u}" alt="Chứng từ ${n + 1}">`; d.onclick = () => viewer(list, n); card.querySelector('.thumbs').append(d); });
      card.querySelector('[data-edit]').onclick = () => entrySheet(p, e, imgs);
    });
    bindChips(projects);
    $('#back').onclick = () => { current = null; render(); };
    $('#edit').onclick = () => projectSheet(p);
  }
  animate();
}

function detailSheet(projects, entries) {
  const total = sum(entries);
  const rows = projects.map(p => ({ p, v: sum(entries.filter(e => e.projectId === p.id)) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
  const s = sheet('Chi tiết vốn đã góp', (rows.map(({ p, v }) => `<button type="button" class="row" data-go="${esc(p.id)}"><span><b>${esc(p.name)}</b><small>${pin(p.place)}</small></span><span><b class="money">${vnd(v)}</b><small>${share(v, total)} tổng vốn</small></span></button>`).join('') || '<p class="mute">Chưa có khoản góp nào.</p>') + `<div class="sumline"><span>Tổng cộng</span><b class="money">${vnd(total)}</b></div>`);
  s.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { s.close(); current = b.dataset.go; render(); scrollTo(0, 0); });
}

function sheet(title, body) {
  const s = $('#sheet');
  s.innerHTML = `<div class="bar"><h2>${title}</h2><button type="button" id="close">Đóng</button></div>${body}`;
  if (!s.open) s.showModal();
  $('#close').onclick = () => s.close();
  return s;
}
const field = (label, name, value, extra = '') => `<label>${label}<input name="${name}" value="${esc(value)}" ${extra}></label>`;
const note = v => `<label>Ghi chú<textarea name="note" rows="3">${esc(v)}</textarea></label>`;
const actions = old => `<button class="primary">Lưu</button>${old ? '<button type="button" class="danger" id="del">Xóa</button>' : ''}`;
function onSave(fn) {
  const form = $('#sheet form');
  form.onsubmit = async ev => {
    ev.preventDefault();
    const btn = form.querySelector('.primary'); btn.disabled = true;
    try { await fn(Object.fromEntries(new FormData(form))); $('#sheet').close(); await render(); toast('Đã lưu'); }
    catch (err) { btn.disabled = false; toast('Không lưu được: ' + (err?.message || 'lỗi bộ nhớ')); }
  };
}

function projectSheet(old) {
  const p = old || {};
  sheet(old ? 'Sửa dự án' : 'Dự án mới', `<form><label>Loại dự án<select name="role"><option value="gop">${ME} góp cho người khác</option><option value="chu"${p.role === 'chu' ? ' selected' : ''}>${ME} đứng chính (nhận góp)</option></select></label>${field('Tên dự án', 'name', p.name, 'required')}${field('Ngày dự án', 'date', old ? p.date : today(), 'type="date"')}${field('Vị trí', 'place', p.place)}${field('Link Google Maps (dán link ghim)', 'map', p.map, 'inputmode="url" autocapitalize="off" autocorrect="off" placeholder="https://maps.app.goo.gl/..."')}<div id="holder">${field('Người nhận tiền', 'holder', p.holder)}</div>${field('Tổng vốn cả nhóm (₫, gồm cả phần tôi)', 'groupTotal', money(p.groupTotal), 'inputmode="numeric"')}${note(p.note)}${actions(old)}</form>`);
  const role = $('[name=role]'), showHolder = () => { $('#holder').hidden = role.value === 'chu'; };
  role.onchange = showHolder; showHolder();
  const g = $('[name=groupTotal]');
  g.oninput = () => { g.value = money(g.value); };
  onSave(async f => { if (f.map.trim() && !/https:\/\//.test(f.map)) throw new Error('link bản đồ phải bắt đầu bằng https://'); if (f.role === 'chu') f.holder = ''; f.groupTotal = Number(f.groupTotal.replace(/\D/g, '')); const id = p.id || uid(); await write(s => s('projects').put({ ...p, ...f, id, updatedAt: Date.now() })); current = id; });
  if (old) $('#del').onclick = async () => {
    if (!confirm('Xóa dự án cùng toàn bộ giao dịch và ảnh?')) return;
    const [es, is] = await Promise.all([all('entries'), all('images')]);
    const ids = new Set(es.filter(e => e.projectId === p.id).map(e => e.id));
    await write(s => { s('projects').delete(p.id); ids.forEach(i => s('entries').delete(i)); is.filter(i => ids.has(i.entryId) || infos(p).some(x => x.id && x.id === i.entryId)).forEach(i => s('images').delete(i.id)); });
    $('#sheet').close(); current = null; render();
  };
}

async function compress(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, 2000 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .85));
    return { type: 'image/jpeg', data: await blob.arrayBuffer() };
  } finally { URL.revokeObjectURL(url); }
}

function entrySheet(p, old, existing = []) {
  const owner = p.role === 'chu';
  const e = old || { date: today(), type: owner ? 'nhan' : 'gop', holder: owner ? '' : p.holder };
  let keep = [...existing], added = [], busy = false;
  sheet(old ? 'Sửa giao dịch' : 'Giao dịch mới', `<form><label>Loại<select name="type">${owner || e.type === 'nhan' ? `<option value="nhan"${e.type === 'nhan' ? ' selected' : ''}>Người khác góp cho ${ME}</option>` : ''}<option value="gop"${(e.type || 'gop') === 'gop' ? ' selected' : ''}>${ME} góp vốn</option><option value="thu"${e.type === 'thu' ? ' selected' : ''}>Thu về (chia lãi, bán đất)</option><option value="hd"${e.type === 'hd' ? ' selected' : ''}>Hợp đồng</option></select></label><div id="hd">${field('Tên / số hợp đồng', 'title', e.title)}</div>${field('Số tiền (₫)', 'amount', e.amount ? e.amount.toLocaleString('vi-VN') : '', 'required inputmode="numeric"')}${field('Ngày', 'date', e.date, 'type="date" required')}${field('Người nhận / người chuyển', 'holder', e.holder)}${note(e.note)}<label>Ảnh chứng từ / hợp đồng (chọn được nhiều ảnh)<input type="file" id="files" accept="image/*" multiple></label><div class="thumbs" id="picked"></div>${actions(old)}</form>`);
  const amount = $('[name=amount]');
  amount.oninput = () => { amount.value = money(amount.value); };
  const type = $('[name=type]');
  const toggle = () => { const hd = type.value === 'hd'; $('#hd').hidden = !hd; amount.closest('label').hidden = hd; amount.required = !hd; };
  const holder = $('[name=holder]'), label = holder.closest('label').firstChild;
  const names = () => {
    const nhan = type.value === 'nhan';
    label.textContent = nhan ? 'Người góp' : 'Người nhận / người chuyển';
    holder.required = nhan;
  };
  type.onchange = () => {
    if (!old && owner) holder.value = '';
    else if (!old) holder.value = p.holder || '';
    toggle(); names();
  };
  toggle(); names();
  const draw = () => {
    $('#picked').innerHTML = '';
    [...keep, ...added].forEach(i => {
      const d = document.createElement('div'); d.className = 'thumb';
      d.innerHTML = `<img src="${imgUrl(i)}" alt="Chứng từ"><button type="button" aria-label="Bỏ ảnh">×</button>`;
      d.querySelector('button').onclick = () => { keep = keep.filter(x => x !== i); added = added.filter(x => x !== i); draw(); };
      $('#picked').append(d);
    });
  };
  draw();
  $('#files').onchange = async ev => {
    const btn = $('#sheet .primary'); busy = true; btn.disabled = true;
    for (const file of ev.target.files) {
      try { added.push(await compress(file)); draw(); } catch { toast('Không đọc được ảnh ' + file.name); }
    }
    ev.target.value = ''; busy = false; btn.disabled = false;
  };
  onSave(async f => {
    if (busy) throw new Error('ảnh đang xử lý');
    const id = e.id || uid();
    const row = { id, type: f.type, projectId: p.id, title: f.title, amount: f.type === 'hd' ? 0 : Number(f.amount.replace(/\D/g, '')), date: f.date, holder: f.holder, note: f.note, updatedAt: Date.now() };
    await write(s => {
      s('entries').put(row);
      existing.filter(i => !keep.includes(i)).forEach(i => s('images').delete(i.id));
      added.forEach(i => s('images').put({ ...i, id: uid(), entryId: id }));
    });
    navigator.storage?.persist?.();
  });
  if (old) $('#del').onclick = async () => {
    if (!confirm('Xóa giao dịch này và ảnh chứng từ?')) return;
    await write(s => { s('entries').delete(old.id); existing.forEach(i => s('images').delete(i.id)); });
    $('#sheet').close(); render();
  };
}

function viewer(list, n) {
  const v = $('#viewer');
  v.innerHTML = `<div class="track">${list.map((u, k) => `<div class="slide"><img src="${u}" alt="Chứng từ ${k + 1}" draggable="false"></div>`).join('')}</div><nav><button id="prev" aria-label="Ảnh trước">‹</button><span id="count"></span><button id="next" aria-label="Ảnh sau">›</button><a class="btn" id="dl">Tải</a><button id="x">Đóng</button></nav>`;
  const track = v.querySelector('.track'), slides = [...track.children];
  const mark = k => { n = k; $('#count').textContent = `${k + 1}/${list.length}`; $('#dl').href = list[k]; $('#dl').download = `chung-tu-${k + 1}.jpg`; };
  // Phóng to/thu nhỏ: scale và độ dời của ảnh đang xem
  let z = 1, tx = 0, ty = 0;
  const apply = (smooth = false) => {
    const d = slides[n], img = d.firstElementChild;
    const mx = Math.max(0, (img.offsetWidth * z - d.clientWidth) / 2), my = Math.max(0, (img.offsetHeight * z - d.clientHeight) / 2);
    tx = Math.min(mx, Math.max(-mx, tx)); ty = Math.min(my, Math.max(-my, ty));
    img.style.transition = smooth ? 'transform .25s ease' : 'none';
    img.style.transform = z > 1 ? `translate(${tx}px, ${ty}px) scale(${z})` : '';
    track.classList.toggle('locked', z > 1);
  };
  const unzoom = () => { if (z !== 1) { z = 1; tx = ty = 0; apply(true); } };
  // Vị trí ngón tay tính từ tâm khung ảnh
  const point = t => { const r = slides[n].getBoundingClientRect(); return { x: t.clientX - r.left - r.width / 2, y: t.clientY - r.top - r.height / 2 }; };
  const zoomTo = (next, from, to = from, smooth = false) => {
    next = Math.min(5, Math.max(1, next));
    tx = to.x - (from.x - tx) * next / z; ty = to.y - (from.y - ty) * next / z;
    z = next; apply(smooth);
  };
  // Vuốt dùng cuộn gốc của trình duyệt nên có quán tính như app Ảnh
  const go = k => { unzoom(); track.scrollTo({ left: (k + list.length) % list.length * track.clientWidth, behavior: 'smooth' }); };
  track.onscroll = () => {
    const k = Math.round(track.scrollLeft / track.clientWidth);
    if (k !== n && slides[k]) { unzoom(); mark(k); }
  };
  slides.forEach(d => d.onclick = e => { if (z > 1) unzoom(); else zoomTo(2.5, point(e), undefined, true); });
  $('#prev').onclick = () => go(n - 1); $('#next').onclick = () => go(n + 1); $('#x').onclick = () => v.close();
  // Vuốt xuống để đóng: ảnh đi theo ngón tay, thả quá 100px thì đóng
  let start = null, last = null, pinch = null, dy = 0;
  const move = y => { track.style.transform = y ? `translateY(${y}px) scale(${1 - Math.min(y, 400) / 1600})` : ''; v.style.opacity = y ? 1 - Math.min(y, 400) / 600 : ''; };
  track.style.transition = ''; v.style.opacity = '';
  const two = e => {
    const a = point(e.touches[0]), b = point(e.touches[1]);
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };
  track.ontouchstart = e => {
    track.style.transition = 'none';
    if (e.touches.length === 2) { pinch = two(e); start = last = null; dy = 0; move(0); return; }
    dy = 0; start = last = e.touches[0];
  };
  // passive: false để chặn trình duyệt tự cuộn khi đang dùng hai ngón
  track.addEventListener('touchmove', onMove, { passive: false });
  function onMove(e) {
    if (e.touches.length === 2 && pinch) {
      e.preventDefault();
      const now = two(e); zoomTo(z * now.d / pinch.d, pinch.m, now.m); pinch = now; return;
    }
    if (!start || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (z > 1) { e.preventDefault(); tx += t.clientX - last.clientX; ty += t.clientY - last.clientY; last = t; apply(); return; }
    const x = t.clientX - start.clientX, y = t.clientY - start.clientY;
    if (!dy && Math.abs(x) > Math.abs(y)) { if (Math.abs(x) > 10) start = null; return; }
    dy = Math.max(0, y); move(dy);
  }
  track.ontouchend = track.ontouchcancel = e => {
    if (e.touches.length < 2) pinch = null;
    // nhấc một ngón sau khi chụm: ngón còn lại tiếp tục kéo ảnh
    if (e.touches.length === 1) { start = last = z > 1 ? e.touches[0] : null; return; }
    if (z < 1.05) unzoom();
    if (!start) return;
    start = null; track.style.transition = 'transform .22s ease';
    if (e.type === 'touchend' && dy > 100) { move(innerHeight); setTimeout(() => { v.close(); v.style.opacity = ''; }, 200); }
    else move(0);
    dy = 0;
  };
  // viewer dựng lại DOM mỗi lần mở nên không bị gắn trùng sự kiện
  mark(n);
  v.showModal();
  track.scrollLeft = n * track.clientWidth;
}

const toBase64 = i => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(new Blob([i.data])); });
async function makeBackup() {
  const [projects, entries, images] = await Promise.all(STORES.map(all));
  const parts = [`{"app":"sodat","version":1,"projects":${JSON.stringify(projects)},"entries":${JSON.stringify(entries)},"images":[`];
  for (const [n, i] of images.entries()) parts.push((n ? ',' : '') + JSON.stringify({ ...i, data: await toBase64(i) }));
  parts.push(']}');
  return new File(parts, `so-dat-${today()}.json`, { type: 'application/json' });
}

async function makeZipBackup() {
  const [projects, entries, images] = await Promise.all(STORES.map(all));
  const safe = t => String(t || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '-').replace(/^\.+/, '').slice(0, 40).trim() || 'du-an';
  const files = [], list = images.map((i, n) => {
    const e = entries.find(x => x.id === i.entryId), p = projects.find(x => x.id === e?.projectId || infos(x).some(t => t.id === i.entryId));
    const name = `anh/${safe(p?.name)}/${safe(e ? e.date : infos(p || {}).find(t => t.id === i.entryId)?.title)}_${n + 1}.jpg`;
    files.push({ name, data: i.data });
    return { id: i.id, entryId: i.entryId, type: i.type, file: name };
  });
  const json = JSON.stringify({ app: 'sodat', version: 1, projects, entries, images: list });
  files.unshift({ name: 'data.json', data: new TextEncoder().encode(json) });
  return new File(makeZip(files), `so-dat-${today()}.zip`, { type: 'application/zip' });
}

// Đọc file ZIP hoặc JSON, trả về dữ liệu có ảnh dạng ArrayBuffer
async function readBackup(file) {
  const buf = await file.arrayBuffer();
  const zip = new Uint8Array(buf, 0, 2).join() === '80,75' ? await readZip(buf) : null;
  if (zip && !zip.has('data.json')) throw new Error('ZIP không có data.json');
  const d = JSON.parse(new TextDecoder().decode(zip ? zip.get('data.json') : buf));
  if (!Array.isArray(d.images)) throw new Error('không phải file sao lưu Sổ Đất');
  d.images = d.images.map(({ file: name, data, ...i }) => {
    const raw = zip ? zip.get(name) : Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer;
    if (!raw) throw new Error('thiếu ảnh trong file sao lưu');
    return { ...i, type: 'image/jpeg', data: raw };
  });
  return d;
}

async function restore(file, replace) {
  const d = await readBackup(file);
  if (d.app !== 'sodat' || !STORES.every(s => Array.isArray(d[s]) && d[s].every(r => typeof r.id === 'string'))) throw new Error('không phải file sao lưu Sổ Đất');
  if (!d.entries.every(e => Number.isFinite(e.amount) && typeof e.date === 'string')) throw new Error('dữ liệu lần góp bị hỏng');
  const mineProjects = await all('projects');
  const mine = new Map([...mineProjects, ...await all('entries')].map(r => [r.id, r.updatedAt]));
  await write(s => {
    if (replace) STORES.forEach(n => s(n).clear());
    // Gộp: bản sửa mới hơn được giữ; ảnh đi theo lần góp được cập nhật
    const newer = r => replace || !mine.has(r.id) || r.updatedAt > mine.get(r.id);
    const changed = new Set();
    const taken = d.projects.filter(newer);
    taken.forEach(r => { s('projects').put(r); infos(r).forEach(x => x.id && changed.add(x.id)); });
    // nhãn đã bị xóa ở bản mới hơn thì ảnh của nó cũng được dọn
    mineProjects.filter(m => taken.some(r => r.id === m.id)).forEach(m => infos(m).forEach(x => x.id && changed.add(x.id)));
    d.entries.filter(newer).forEach(r => { s('entries').put(r); changed.add(r.id); });
    const cursor = s('images').openCursor();
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (c) { if (changed.has(c.value.entryId)) c.delete(); c.continue(); }
      else d.images.filter(i => changed.has(i.entryId)).forEach(i => s('images').put(i));
    };
  });
}

function backupSheet() {
  sheet('Sao lưu & khôi phục', `<form><p class="mute">File sao lưu (ZIP hoặc JSON) gồm dự án, các khoản góp, thu về và ảnh chứng từ. File không được mã hóa, hãy cất ở nơi riêng tư.</p><button type="button" class="primary" id="makezip">Tạo file ZIP (ảnh riêng từng file)</button><button type="button" id="make">Tạo file JSON</button><button type="button" class="primary" id="save" hidden>Lưu file vào máy</button><label>Nhập từ file ZIP hoặc JSON<input type="file" id="import" accept=".zip,.json,application/zip,application/json"></label><button type="button" id="merge">Gộp với dữ liệu hiện có</button><button type="button" class="danger" id="replace">Ghi đè toàn bộ</button></form>`);
  $('#sheet form').onsubmit = e => e.preventDefault();
  let backup;
  const create = fn => async () => {
    backup = null; $('#save').hidden = true;
    try { toast('Đang tạo file…'); backup = await fn(); $('#save').hidden = false; toast('Xong, bấm "Lưu file vào máy"'); }
    catch { toast('Không tạo được file sao lưu'); }
  };
  $('#make').onclick = create(makeBackup);
  $('#makezip').onclick = create(makeZipBackup);
  // Tách 2 bước vì iPhone chỉ cho mở bảng Chia sẻ ngay sau khi chạm
  $('#save').onclick = async () => {
    if (navigator.canShare?.({ files: [backup] })) {
      try { await navigator.share({ files: [backup] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(backup); a.download = backup.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  const run = async replace => {
    const file = $('#import').files[0];
    if (!file) return toast('Hãy chọn file trước');
    if (replace && !confirm('Xóa dữ liệu hiện có và thay bằng file này?')) return;
    try { await restore(file, replace); $('#sheet').close(); current = null; await render(); toast('Đã khôi phục'); }
    catch (e) { toast('Không nhập được: ' + e.message); }
  };
  $('#merge').onclick = () => run(false); $('#replace').onclick = () => run(true);
}

$('#fab').onclick = async () => {
  const p = current && (await all('projects')).find(x => x.id === current);
  p ? entrySheet(p) : projectSheet();
};
open().then(d => { db = d; return render(); }).catch(() => toast('Trình duyệt không mở được bộ nhớ'));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
