// Giao diện: 'a' (Giấy mịn, mặc định) hoặc 'old' (như trước)
function applySkin(v){
  try { if (v) localStorage.setItem('skin', v); v = localStorage.getItem('skin') || 'a'; } catch { v = v || 'a'; }
  if (v === 'old') delete document.documentElement.dataset.skin; else document.documentElement.dataset.skin = 'a';
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = v === 'old' ? '#1f4d3a' : '#F4F6F1';
  return v;
}
applySkin();
// Đóng form có hiệu ứng trượt xuống rồi mới đóng thật
(() => {
  const nativeClose = HTMLDialogElement.prototype.close;
  HTMLDialogElement.prototype.close = function (v) {
    if (this.id !== 'sheet' || !this.open || this._ct || matchMedia('(prefers-reduced-motion:reduce)').matches) return nativeClose.call(this, v);
    this.classList.add('closing');
    this._ct = setTimeout(() => { this._ct = 0; this.classList.remove('closing'); nativeClose.call(this, v); }, 230);
  };
})();
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const vnd = n => Number(n).toLocaleString('vi-VN') + ' ₫';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const STORES = ['projects', 'entries', 'images', 'names'];
let lastData = { projects: [], entries: [] }, db, current = null, query = '', urls = [];

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('sodat', 2);
  r.onupgradeneeded = () => STORES.forEach(s => { if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); });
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
// khoản thu có trích lại cho người khác chỉ tính phần Thắng BL giữ
const passedOn = e => (e.shares || []).reduce((n, x) => n + x.amount, 0);
const own = e => e.type === 'thu' ? e.amount - passedOn(e) : e.amount;
const sum = (a, type = 'gop') => a.reduce((n, e) => n + ((e.type || 'gop') === type ? own(e) : 0), 0);
// chia khoản tiền về theo tỷ lệ vốn qua Thắng BL: phần mình + phần từng người góp cùng
function splitShares(es, amount, p) {
  if (p?.partners?.length) {
    const shares = p.partners.map(x => ({ name: x.name, amount: Math.round(amount * x.pct / 100) }));
    return { shares, mine: amount - shares.reduce((n, x) => n + x.amount, 0), pool: 0, myRatio: 1 - p.partners.reduce((n, x) => n + x.pct, 0) / 100 };
  }
  const mine = sum(es), others = new Map();
  es.filter(e => e.type === 'nhan').forEach(e => { const n = String(e.holder || '').trim() || 'Chưa ghi tên'; others.set(n, (others.get(n) || 0) + e.amount); });
  const pool = mine + [...others.values()].reduce((a, b) => a + b, 0);
  const shares = pool > 0 ? [...others].map(([name, v]) => ({ name, amount: Math.round(amount * v / pool) })) : [];
  return { shares, mine: amount - shares.reduce((n, x) => n + x.amount, 0), pool, myRatio: pool ? mine / pool : 0 };
}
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
const who = (n, vai = 'gop') => n ? `<span class="who ${vai}"${n === ME ? '' : ` data-who="${esc(n)}"`}>${esc(n)}</span>` : '';
document.addEventListener('click', ev => {
  const t = ev.target.closest && ev.target.closest('[data-who]'); if (!t) return;
  ev.stopPropagation(); ev.preventDefault(); personView(null, t.dataset.who);
}, true);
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
// dự án có tiền người khác góp: 'chu' (đứng chính) và 'tg' (trung gian: gom vốn rồi góp chung cho người nhận)
const pooled = r => r === 'chu' || r === 'tg';
// Sổ tên: danh sách tên đã lưu, gợi ý ở các ô nhập tên
let nameBook = [];
const nameKey = n => String(n || '').trim().toLowerCase();
const loadNames = async () => { nameBook = (await all('names')).sort((a, b) => a.name.localeCompare(b.name, 'vi')); };
async function addName(name, note = '') {
  name = String(name || '').trim();
  if (!name) return false;
  if (nameBook.some(x => nameKey(x.name) === nameKey(name))) { toast('Tên này đã có trong sổ'); return false; }
  await write(s => s('names').put({ id: uid(), name, note }));
  await loadNames(); toast('Đã lưu vào sổ tên'); return true;
}
function suggest(input) {
  const box = document.createElement('div'); box.className = 'suggest'; box.hidden = true; input.after(box);
  input.autocomplete = 'off';
  const draw = () => {
    const q = nameKey(input.value);
    const list = nameBook.filter(x => nameKey(x.name).includes(q) && nameKey(x.name) !== q).slice(0, 12);
    const isNew = q && !nameBook.some(x => nameKey(x.name) === q);
    box.innerHTML = list.map(x => `<button type="button" class="chip pick" data-n="${esc(x.name)}">${esc(x.name)}</button>`).join('') + (isNew ? `<button type="button" class="chip add save">＋ Lưu “${esc(input.value.trim())}” vào sổ tên</button>` : '');
    box.hidden = !box.innerHTML;
  };
  box.onclick = async ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.n !== undefined) { input.value = b.dataset.n; input.dispatchEvent(new Event('input', { bubbles: true })); }
    else await addName(input.value);
    draw();
  };
  input.addEventListener('focus', draw); input.addEventListener('input', draw);
  input.addEventListener('blur', () => setTimeout(() => { box.hidden = true; }, 250));
}
const bindNames = root => root.querySelectorAll('[name=holder],[name=to],.pn').forEach(i => { if (!i.dataset.sg) { i.dataset.sg = 1; suggest(i); } });
function nameSheet(editing = null) {
  navView(() => nameSheet(editing));
  const x = editing ? nameBook.find(n => n.id === editing) : null;
  sheet('Sổ tên', `<form id="nf"><label>Tên<input name="nm" required maxlength="40" autocomplete="off" value="${esc(x?.name)}"></label><label>Ghi chú (không bắt buộc)<input name="nt" maxlength="60" autocomplete="off" placeholder="Số điện thoại, quan hệ..." value="${esc(x?.note)}"></label><button class="primary">${x ? 'Lưu thay đổi' : 'Thêm vào sổ'}</button>${x ? '<button type="button" class="danger" id="nd">Xóa tên này</button><button type="button" id="nc">Hủy</button>' : ''}</form><button type="button" id="nimp" class="wide">Nhập các tên đã dùng trong app</button><div class="names">${nameBook.map(n => `<button type="button" class="row" data-id="${esc(n.id)}"><span><b>${esc(n.name)}</b><small>${esc(n.note)}</small></span><span>Xem ›</span></button>`).join('') || '<p class="mute">Sổ tên đang trống.</p>'}</div>`);
  const form = $('#nf');
  form.onsubmit = async ev => {
    ev.preventDefault();
    const nm = form.nm.value.trim(), nt = form.nt.value.trim();
    if (nameBook.some(n => n.id !== editing && nameKey(n.name) === nameKey(nm))) return toast('Tên này đã có trong sổ');
    await write(s => s('names').put({ id: editing || uid(), name: nm, note: nt }));
    await loadNames(); nameSheet(); toast('Đã lưu');
  };
  if (x) { $('#nd').onclick = async () => { if (!confirm('Xóa tên này khỏi sổ? Các giao dịch đã ghi không bị đổi.')) return; await write(s => s('names').delete(editing)); await loadNames(); nameSheet(); }; $('#nc').onclick = () => nameSheet(); }
  $('#nimp').onclick = async () => {
    const [ps, es] = await Promise.all([all('projects'), all('entries')]);
    const found = [...ps.flatMap(p => [p.holder, ...(p.partners || []).map(t => t.name)]), ...es.flatMap(e => [e.holder, e.to, ...(e.shares || []).map(t => t.name)])];
    const fresh = [...new Map(found.map(n => [nameKey(n), String(n || '').trim()]).filter(([k]) => k && !nameBook.some(b => nameKey(b.name) === k))).values()];
    if (!fresh.length) return toast('Không có tên mới để nhập');
    await write(s => fresh.forEach(name => s('names').put({ id: uid(), name, note: '' })));
    await loadNames(); nameSheet(); toast(`Đã nhập ${fresh.length} tên`);
  };
  document.querySelectorAll('#sheet .names [data-id]').forEach(b => b.onclick = () => personView(b.dataset.id));
}
async function personView(id, byName) {
  curOrigin = () => personView(id, byName);
  await loadNames();
  const n = id ? nameBook.find(x => x.id === id) : nameBook.find(x => nameKey(x.name) === nameKey(byName)) || { name: byName, note: '' };
  if (!n || !n.name) return nameSheet();
  const [ps, es] = await Promise.all([all('projects'), all('entries')]);
  const x = peopleStats(ps, es).find(q => nameKey(q.label) === nameKey(n.name)) || { got: 0, gave: 0, back: 0, paid: 0, by: { got: new Map(), gave: new Map(), back: new Map(), paid: new Map() } };
  const blk = (f, title) => !x.by[f].size ? '' : `<section class="pblk pv pv-${f}"><div class="sumline"><span>${title}</span><b class="money">${vnd(x[f])}</b></div>${[...x.by[f]].map(([pn, v]) => projRow(x, f, pn, v, es)).join('') || '<p class="mute">Chưa có.</p>'}</section>`;
  navView(() => personView(id, byName));
  sheet(n.name, `<p class="mute">${esc(n.note)}</p>${blk('got', 'Đã nhận vốn') + blk('gave', 'Vốn góp') + blk('paid', 'Đã được trích lại') + blk('back', 'Đã chuyển lại') || '<p class="mute">Chưa có giao dịch nào.</p>'}<div class="dact">${n.id ? '<button type="button" id="pe">Sửa tên</button>' : '<button type="button" id="padd2">Lưu vào sổ tên</button>'}<button type="button" class="primary" id="pb">${id ? '‹ Về sổ tên' : 'Đóng'}</button></div>`);
  document.querySelectorAll('#sheet .prow').forEach(b => b.onclick = () => slideToggle(b));
  $('#sheet').classList.add('detail');
  if (n.id) $('#pe').onclick = () => nameSheet(n.id); else $('#padd2').onclick = async () => { await write(st => st('names').put({ id: uid(), name: n.name, note: '' })); await loadNames(); toast('Đã lưu vào sổ tên'); personView(null, n.name); };
  $('#pb').onclick = () => sheetStack.length ? sheetBack() : id ? nameSheet() : $('#sheet').close();
}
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
  const out = sum(es), back = sum(es, 'thu'), got = sum(es, 'nhan'), owner = pooled(p?.role);
  const group = p?.groupTotal || (owner || got ? out + got : 0);
  const people = new Map();
  es.filter(e => e.type === 'nhan').forEach(e => people.set(e.holder, (people.get(e.holder) || 0) + e.amount));
  const passed = es.reduce((n, e) => n + passedOn(e), 0);
  const tile = (label, value) => `<div><span>${label}</span><b>${value}</b></div>`;
  const rows = p && people.size ? `<ul class="people">${[...people].map(([n, v]) => `<li>${who(n)}<b>${vnd(v)}</b><i>${share(v, group)}</i></li>`).join('')}</ul>` : '';
  return `<div class="tiles">${owner || got ? `<div class="tclick" data-stat="gave" data-pid="${p ? esc(p.id) : ''}" role="button" tabindex="0"><span>Cổ đông F2 góp ›</span><b>${vnd(got)}</b></div>` : ''}${p ? tile('Đã thu về (phần tôi)', vnd(back)) : `<div class="tclick" id="recov" role="button" tabindex="0"><span>Đã thu về (phần tôi) ›</span><b>${vnd(back)}</b></div>`}${passed ? `<div class="tclick" data-stat="paid" data-pid="${p ? esc(p.id) : ''}" role="button" tabindex="0"><span>Đã trích lại cho F2 ›</span><b>${vnd(passed)}</b></div>` : ''}${p ? `<div class="tclick" data-stat="net" data-pid="${p ? esc(p.id) : ''}" role="button" tabindex="0"><span>${back > out ? 'Lời' : 'Số dư'} ›</span><b>${back > out ? signed(back - out) : vnd(out - back)}</b></div>` : ''}${p?.partners?.length ? tile('Tỷ lệ chia lời của tôi', (100 - p.partners.reduce((n, x) => n + x.pct, 0)).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + '%') : ''}${p ? tile('Vốn cả nhóm', group ? vnd(group) : 'chưa nhập') + tile('Tỷ lệ của tôi', share(out, group)) : ''}</div>` + rows;
};

// Thanh dài: vốn góp tổng, tiền lời (phần tôi), tổng tiền lời
function profitBar(es, p) {
  const out = sum(es), got = sum(es, 'nhan'), G = p?.groupTotal || (pooled(p?.role) || got ? out + got : out);
  const T = es.filter(e => e.type === 'thu').reduce((n, e) => n + e.amount, 0);
  if (!(G > 0) || !(T > 0)) return '';
  const own = sum(es, 'thu'), L = Math.max(0, T - G), myL = Math.min(L, Math.max(0, own - out)), otherL = L - myL;
  const S = Math.max(T, G), pc = n => (n / S * 100).toFixed(2);
  const rest = Math.max(0, G - T);
  const segs = `<i class="s cap" style="width:${pc(Math.min(T, G))}%" title="Vốn góp tổng"></i>${rest ? `<i class="s rest" style="width:${pc(rest)}%" title="Chưa thu hồi"></i>` : ''}${myL ? `<i class="s me" style="width:${pc(myL)}%" title="Tiền lời của tôi"></i>` : ''}${otherL ? `<i class="s oth" style="width:${pc(otherL)}%" title="Phần lời người khác"></i>` : ''}`;
  const status = T >= G ? `<span class="pbstat ok">✓ Đã thu đủ vốn · phần còn lại là lời</span>` : `<span class="pbstat">Đã thu ${Math.round(T / G * 100)}% vốn góp tổng · còn ${vnd(G - T)}</span>`;
  return `<div class="pbar"><div class="pbtitle"><span>Vốn và tiền lời</span><b>Tổng thu về ${vnd(T)}</b></div><div class="pbtrack">${segs}<u class="tick" style="left:${pc(Math.min(G, S))}%"></u></div><div class="pbleg"><span><i class="d cap"></i><small>Vốn góp tổng</small><b>${vnd(G)}</b></span><span><i class="d me"></i><small>Tiền lời của tôi</small><b>${vnd(myL)}</b></span><span><i class="d tot"></i><small>Tổng tiền lời</small><b>${vnd(L)}</b></span></div>${status}</div>`;
}

const cardHtml = (e, p) => `<article class="card entry e-${['nhan', 'thu', 'hd'].includes(e.type) ? e.type : 'gop'}" data-e="${esc(e.id)}"><div class="bar"><div><p class="kind">${e.type === 'hd' ? 'Hợp đồng' : e.type === 'thu' ? 'Thu về' : e.type === 'nhan' ? 'Cổ đông F2' : 'Góp vốn'}</p><p class="mute">${dmy(e.date)}</p></div><button data-edit>Sửa</button></div><p class="money">${e.type === 'hd' ? esc(e.title || 'Hợp đồng') : vnd(e.amount)}</p><p class="roles">${e.type === 'nhan' ? (who(e.holder) || 'Người khác') + ' → ' + who(ME, 'nhan') + ((e.to ?? (p.role === 'tg' ? p.holder : '')) ? ' → ' + who(e.to ?? p.holder, 'nhan') : '') : e.type === 'thu' ? (who(e.holder) || 'Người chuyển') + ' → ' + who(ME, 'nhan') : e.type === 'hd' ? who(e.holder, 'nhan') : who(ME) + ' → ' + (who(e.holder || p.holder, 'nhan') || 'dự án')}</p>${e.shares?.length ? `<div class="splitlist"><div><span>${who(ME, 'nhan')} giữ</span><b>${vnd(own(e))}</b></div>${e.shares.map(x => `<div><span>${who(x.name, 'nhan')} <small>trích lại</small></span><b>${vnd(x.amount)}</b></div>`).join('')}</div>` : ''}<p class="mute">${esc(e.note)}</p><div class="thumbs"></div></article>`;
const GROUPS = [['gop', ME + ' góp vốn'], ['nhan', 'Người khác góp cho ' + ME], ['thu', 'Thu về (chia lời)'], ['hd', 'Hợp đồng']];
const typeOf = e => ['nhan', 'thu', 'hd'].includes(e.type) ? e.type : 'gop';
const openGroups = new Set(); // nhóm đang mở, giữ trong phiên dùng
function groupsHtml(es, p) {
  return GROUPS.map(([k, label]) => {
    const list = es.filter(e => typeOf(e) === k); if (!list.length) return '';
    const open = openGroups.has(k), total = list.reduce((n, e) => n + e.amount, 0);
    const sub = k === 'thu' && list.some(e => e.shares?.length) ? `${ME} giữ ${vnd(sum(list, 'thu'))}` : '';
    return `<section class="group g-${k}${open ? ' open' : ''}" data-g="${k}"><button type="button" class="ghead" aria-expanded="${open}"><span class="gtitle">${label}<small>${list.length} khoản</small></span><span class="gsum">${k === 'hd' ? '' : `<b class="money">${vnd(total)}</b>`}${sub ? `<small>${sub}</small>` : ''}</span><span class="chev" aria-hidden="true">›</span></button><div class="gbody"><div class="gin">${list.map(e => cardHtml(e, p)).join('')}</div></div></section>`;
  }).join('');
}
const bindGroups = root => root.querySelectorAll('.ghead').forEach(b => b.onclick = () => {
  const sec = b.parentElement, open = !sec.classList.contains('open');
  sec.classList.toggle('open', open); b.setAttribute('aria-expanded', open);
  open ? openGroups.add(sec.dataset.g) : openGroups.delete(sec.dataset.g);
});
async function render() {
  await loadNames();
  const [projects, entries, images] = await Promise.all(STORES.map(all));
  urls.forEach(URL.revokeObjectURL); urls = [];
  lastData = { projects, entries };
  const p = projects.find(x => x.id === current);
  const view = $('#view'), top = $('#top');
  if (!p) {
    current = null;
    const bal = balances(projects, entries);
    top.innerHTML = `<div><div class="bar"><h1>Sổ Đất</h1><span class="tbtns"><button id="namebtn">Sổ tên</button><button id="backup">Sao lưu</button></span></div><small>Số dư vốn đang góp (dự án chưa hoàn vốn)</small><div class="totalrow"><div class="total">${vnd(bal.filter(x => x.left > 0).reduce((n, x) => n + x.left, 0))}</div><button id="detail">Chi tiết</button></div><small class="cap"><span class="k1"><b>${bal.filter(x => x.left > 0).length}</b> dự án đang góp hiện tại</span><br><span class="k2"><b>${bal.filter(x => x.left <= 0).length}</b> dự án đã thu gốc</span><br><span class="k3">Tổng đã góp từ trước đến nay: </span><b class="k3b">${vnd(sum(entries))}</b></small>${stats(entries)}</div>`;
    view.innerHTML = `<input class="wide" id="q" type="search" placeholder="Tìm dự án, vị trí, người nhận" value="${esc(query)}"><div class="wide" id="list" style="display:contents"></div>`;
    const list = () => {
      const found = projects.filter(x => `${x.name} ${x.place} ${x.holder}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => (!!b.fav - !!a.fav) || lastTouch(b, entries) - lastTouch(a, entries));
      $('#list').innerHTML = found.map(x => { const es = entries.filter(e => e.projectId === x.id); const group = x.groupTotal || (pooled(x.role) || sum(es, 'nhan') ? sum(es) + sum(es, 'nhan') : 0); return `<article class="card tap${x.role === 'chu' ? ' chu' : x.role === 'tg' ? ' tg' : ''}" data-id="${esc(x.id)}"><div class="title"><small class="tag">${x.role === 'chu' ? 'Đứng chính' : x.role === 'tg' ? 'Trung gian' : 'Góp vốn'}</small><time>${dmy(x.date || es.map(e => e.date).sort()[0])}</time><button type="button" class="favbtn${x.fav ? ' on' : ''}" data-fav="${esc(x.id)}" aria-pressed="${!!x.fav}" aria-label="${x.fav ? 'Bỏ yêu thích' : 'Yêu thích'}">${x.fav ? '★' : '☆'}</button><h3>${esc(x.name)}</h3></div><div class="chips">${mapLink(x)}${chips(x)}</div><p class="roles">${x.role === 'chu' ? who(ME, 'nhan') + ' đứng chính' : x.role === 'tg' ? who(ME) + ' + người khác góp chung cho ' + (who(x.holder, 'nhan') || 'người nhận') : who(ME) + ' góp cho ' + (who(x.holder, 'nhan') || 'người khác')}</p><div class="amount"><span>Đã góp</span><p class="money">${vnd(sum(es))}</p></div>${pooled(x.role) || sum(es, 'nhan') ? `<div class="amount"><span>Cổ đông F2</span><p class="money">${vnd(sum(es, 'nhan'))}</p></div>` : ''}${bar(sum(es), group)}<div class="facts"><div><span>Lần góp</span><b>${es.filter(e => (e.type || 'gop') === 'gop').length}</b></div><div><span>Tỷ lệ</span><b>${share(sum(es), group)}</b></div><div><span>Thu − góp</span><b>${signed(sum(es, 'thu') - sum(es))}</b></div></div></article>`; }).join('') || '<p class="wide mute">Chưa có dự án. Bấm ＋ để thêm.</p>';
      document.querySelectorAll('.maplink').forEach(a => a.onclick = ev => ev.stopPropagation());
      bindChips(projects);
      document.querySelectorAll('.favbtn').forEach(b => b.onclick = async ev => {
        ev.stopPropagation();
        const x = projects.find(p => p.id === b.dataset.fav); if (!x) return;
        x.fav = !x.fav;
        await write(s => { s('projects').put({ ...x }); });
        list(); toast(x.fav ? 'Đã đưa lên đầu (yêu thích)' : 'Đã bỏ yêu thích');
      });
      document.querySelectorAll('[data-id]').forEach(c => c.onclick = () => { current = c.dataset.id; openGroups.clear(); render(); scrollTo(0, 0); });
    };
    list();
    $('#q').oninput = e => { query = e.target.value; list(); };
    $('#backup').onclick = backupSheet;
    $('#namebtn').onclick = () => nameSheet();
    $('#detail').onclick = () => detailSheet(projects, entries);
    $('#recov').onclick = () => recoverSheet(projects, entries);
  } else {
    const es = entries.filter(e => e.projectId === p.id).sort((a, b) => b.date.localeCompare(a.date));
    top.innerHTML = `<div><div class="bar"><button id="back">‹ Quay lại</button><button id="edit">Sửa dự án</button></div><h1>${esc(p.name)}</h1><small>${[p.role === 'chu' ? who(ME, 'nhan') + ' đứng chính' : p.role === 'tg' ? who(ME) + ' + người khác góp chung cho ' + (who(p.holder, 'nhan') || 'người nhận') : p.holder ? 'Người nhận: ' + who(p.holder, 'nhan') : ''].filter(Boolean).join(' · ')}</small><div class="chips">${mapLink(p)}${chips(p, true)}</div><small>${ME} đã góp</small><div class="total">${vnd(sum(es))}</div>${stats(es, p)}${bar(sum(es), p.groupTotal || (pooled(p.role) || sum(es, 'nhan') ? sum(es) + sum(es, 'nhan') : 0))}${profitBar(es, p)}</div>`;
    view.innerHTML = (p.note ? `<p class="wide mute">${esc(p.note)}</p>` : '') + (groupsHtml(es, p) || '<p class="wide mute">Chưa có giao dịch nào. Bấm ＋ để thêm.</p>');
    es.forEach(e => {
      const card = view.querySelector(`[data-e="${CSS.escape(e.id)}"]`);
      const imgs = images.filter(i => i.entryId === e.id), list = imgs.map(imgUrl);
      list.forEach((u, n) => { const d = document.createElement('div'); d.className = 'thumb'; d.innerHTML = `<img src="${u}" alt="Chứng từ ${n + 1}">`; d.onclick = () => viewer(list, n); card.querySelector('.thumbs').append(d); });
      card.querySelector('[data-edit]').onclick = ev => { ev.stopPropagation(); entrySheet(p, e, imgs); };
      card.onclick = ev => { if (!ev.target.closest('.thumb,button')) entryDetail(p, e, imgs); };
    });
    bindChips(projects);
    bindGroups(view);
    $('#back').onclick = () => { if (projReturn) history.back(); else { current = null; render(); } };
    $('#edit').onclick = () => projectSheet(p);
  }
  animate();
}


// Màu riêng cho từng dự án (cố định theo tên)
const PJ = [['#2f7a55','#e3f2ea'],['#b07f2c','#f7eed8'],['#2a6ca8','#e0ecf7'],['#9a3a68','#f6e2ec'],['#c0562b','#fae6dc'],['#6a4cb0','#ebe5f7'],['#118a8a','#dcf1f0'],['#7a8a1c','#eef2d4'],['#b83a3a','#f8e1e1'],['#4a5a6a','#e4e9ee']];
function pjColor(name) { let h = 0; for (const c of String(name || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PJ[h % PJ.length]; }
function pjStyle(name) { const [c, t] = pjColor(name); return `--pj:${c};--pjt:${t}`; }
// Mở / đóng mượt bằng chiều cao
function slideToggle(btn) {
  const d = btn.nextElementSibling; if (!d) return;
  const open = !d.classList.contains('open');
  btn.setAttribute('aria-expanded', open); btn.classList.toggle('open', open); d.classList.toggle('open', open);
}


// Gom tiền theo từng người: got = đã nhận (từ tôi góp và tiền tôi chuyển tiếp), gave = đã góp cho tôi, back = đã chuyển lại (thu về)
function projRow(x, f, pn, v, es) {
  const its = (x.items?.[f] || []).filter(i => i.project === pn);
  let extra = '';
  if (f === 'gave' && its.length) {
    const key = String(x.label || '').trim().toLowerCase(), pid = its[0].pid;
    const chia = (es || []).filter(e => e.projectId === pid && e.type === 'thu').reduce((n, e) => n + (e.shares || []).filter(q => String(q.name || '').trim().toLowerCase() === key).reduce((m, q) => m + q.amount, 0), 0);
    extra = `<span class="led"><span class="led3"><span><small>Đã góp</small><b>${vnd(v)}</b></span><span><small>Đã chia lời</small><b class="pos">${vnd(chia)}</b></span><span><small>Còn lại</small><b>${vnd(Math.max(0, v - chia))}</b></span></span></span>`;
  }
  return `<button type="button" class="row prow${extra ? ' withled' : ''}" style="${pjStyle(pn)}" aria-expanded="false"><span class="ptop"><span class="pjn"><i class="pjdot">${esc(String(pn || '?').trim().charAt(0).toUpperCase())}</i><b>${esc(pn)}</b></span><span class="money">${extra ? '' : vnd(v)} <i class="chev">›</i></span></span>${extra}</button><div class="pdet" style="${pjStyle(pn)}"><div class="pin"><div class="pim">${its.sort((a, b) => b.date.localeCompare(a.date)).map(i => itemHtml(i, es, f)).join('')}</div></div></div>`;
}
function itemHtml(i, es, f) {
  const party = i.from === ME ? i.to : i.from, key = String(party || '').trim().toLowerCase();
  const bullets = (f === 'paid' || f === 'gave') ? [] : (es || []).filter(e => e.projectId === i.pid && e.type === 'thu').sort((a, b) => (a.date || '').localeCompare(b.date || '')).map(e => ({ e, sh: (e.shares || []).filter(x => String(x.name || '').trim().toLowerCase() === key) })).filter(x => x.sh.length).map(({ e, sh }) => `<li><small>${dmy(e.date)}</small><span>Thu về <b class="money">${vnd(e.amount)}</b></span><span class="sub">Trích lại cho ${who(party, 'nhan')}</span><b class="money">${vnd(sh.reduce((n, x) => n + x.amount, 0))}</b></li>`);
  return `<div class="pitem" data-eid="${esc(i.eid || '')}" data-pid="${esc(i.pid)}" role="button" tabindex="0"><div class="pi1"><small>${dmy(i.date)}</small><b class="money">${vnd(i.amount)}</b></div><div class="flow">${who(i.from)} → ${who(i.to, 'nhan')}</div>${i.src ? `<small class="pnote">Từ đợt thu về ${vnd(i.src)}</small>` : ''}${i.note ? `<small class="pnote">${esc(i.note)}</small>` : ''}${bullets.length ? `<ul class="plist"><li class="ph">Chia lời</li>${bullets.join('')}</ul>` : ''}</div>`;
}
let curOrigin = null;
let sheetStack = [], sheetCur = null, pendingView = null, popping = false;
const navView = f => { pendingView = f; };
const sheetBack = () => sheetStack.length ? history.back() : $('#sheet').close();
function entryDetail(p, e, imgs, back) {
  navView(() => entryDetail(p, e, imgs, back));
  const kind = { hd: 'Hợp đồng', thu: 'Thu về', nhan: 'Cổ đông F2' }[e.type] || 'Góp vốn';
  const to = e.to ?? (p.role === 'tg' ? p.holder : '');
  const line = (k, v) => v ? `<div class="row"><span class="k"><small>${k}</small></span><span class="v"><b>${v}</b></span></div>` : '';
  const who2 = e.type === 'nhan' ? (who(e.holder) || 'Người khác') + ' → ' + who(ME, 'nhan') + (to ? ' → ' + who(to, 'nhan') : '') : e.type === 'thu' ? (who(e.holder) || 'Người chuyển') + ' → ' + who(ME, 'nhan') : e.type === 'hd' ? who(e.holder, 'nhan') : who(ME) + ' → ' + (who(e.holder || p.holder, 'nhan') || 'dự án');
  sheet(kind, `<div class="pblk">${line('Dự án', esc(p.name))}${line('Ngày', dmy(e.date))}${e.type === 'hd' ? line('Tên hợp đồng', esc(e.title)) : line('Số tiền', `<span class="money">${vnd(e.amount)}</span>`)}${line('Người', who2)}${e.shares?.length ? line('Thắng BL giữ', vnd(own(e))) + e.shares.map(x => line('Trích lại ' + esc(x.name), vnd(x.amount))).join('') : ''}${e.note ? `<div class="row notebox"><small>Ghi chú</small><p>${esc(e.note)}</p></div>` : ''}</div><div class="thumbs" id="dth"></div><div class="dact"><button type="button" id="dclose">Đóng</button><button type="button" class="primary" id="dedit">Sửa</button></div>`);
  $('#sheet').classList.add('detail');
  const list = imgs.map(imgUrl);
  list.forEach((u, n) => { const d = document.createElement('div'); d.className = 'thumb'; d.innerHTML = `<img src="${u}" alt="Chứng từ ${n + 1}">`; d.onclick = () => viewer(list, n); $('#dth').append(d); });
  $('#dclose').onclick = sheetBack;
  $('#dedit').onclick = () => entrySheet(p, e, imgs);
}
function peopleStats(projects, entries) {
  const people = new Map();
  const add = (name, field, e, p, from, to, date, src) => {
    const label = String(name || '').trim() || 'Chưa ghi tên', key = label.toLowerCase();
    if (!people.has(key)) people.set(key, { label, got: 0, gave: 0, back: 0, paid: 0, by: { got: new Map(), gave: new Map(), back: new Map(), paid: new Map() }, items: { got: [], gave: [], back: [], paid: [] } });
    const x = people.get(key); x[field] += e.amount; x.by[field].set(p.name, (x.by[field].get(p.name) || 0) + e.amount);
    x.items[field].push({ pid: p.id, project: p.name, amount: e.amount, from: from || 'Chưa ghi tên', to: to || 'Chưa ghi tên', date: date || '', note: e.note || '', src: src || 0, eid: e.id });
  };
  for (const e of entries) {
    const p = projects.find(x => x.id === e.projectId); if (!p) continue;
    const t = e.type || 'gop';
    if (t === 'gop') add(e.holder || p.holder, 'got', e, p, ME, e.holder || p.holder, e.date);
    else if (t === 'nhan') { add(e.holder, 'gave', e, p, e.holder, ME, e.date); const to = e.to ?? (p.role === 'tg' ? p.holder : ''); if (to) add(to, 'got', e, p, ME, to, e.date); }
    else if (t === 'thu') { add(e.holder, 'back', e, p, e.holder, ME, e.date); (e.shares || []).forEach(x => add(x.name, 'paid', { amount: x.amount, note: e.note }, p, ME, x.name, e.date, e.amount)); }
  }
  return [...people.values()];
}

document.addEventListener('click', ev => {
  const t = ev.target.closest && ev.target.closest('[data-stat]'); if (t) { statSheet(t.dataset.stat, t.dataset.pid); return; }
  const it = ev.target.closest && ev.target.closest('.pitem[data-eid]');
  if (it && it.dataset.eid && !ev.target.closest('[data-who]')) openItem(it.dataset.pid, it.dataset.eid);
});
function statSheet(field, pid) {
  navView(() => statSheet(field, pid));
  curOrigin = () => statSheet(field, pid);
  const projects = pid ? lastData.projects.filter(p => p.id === pid) : lastData.projects;
  const entries = pid ? lastData.entries.filter(e => e.projectId === pid) : lastData.entries;
  if (field === 'net' && pid) {
    const out = sum(entries), back = sum(entries, 'thu');
    return sheet(projects[0]?.name || 'Thu về', `<div class="pblk"><div class="row"><span><b>Góp</b></span><span class="money">${vnd(out)}</span></div><div class="row"><span><b>Đã thu</b></span><span class="money">${vnd(back)}</span></div></div>`);
  }
  if (field === 'net') return recoverSheet(projects, entries);
  const list = peopleStats(projects, entries).filter(x => x[field] > 0).sort((a, b) => b[field] - a[field]), all = list.reduce((n, x) => n + x[field], 0);
  const title = field === 'gave' ? 'Cổ đông F2 góp cho ' + ME : ME + ' đã trích lại';
  const note = field === 'gave' ? 'Người đã góp tiền cho ' + ME + ' (cổ đông F2). Bấm vào một người để xem các dự án, rồi bấm dự án để xem từng khoản.' : 'Số tiền ' + ME + ' đã trích lại cho từng người từ các lần chia lời. Bấm vào một dự án để xem từng khoản.';
  const rows = list.map(x => `<section class="pblk pperson"><button type="button" class="phead" aria-expanded="false"><span class="sumline"><span>${who(x.label, 'nhan')}</span><b class="money">${vnd(x[field])} <i class="chev">›</i></b></span><small class="mute">${share(x[field], all)} trên tổng ${vnd(all)} · ${x.by[field].size} dự án</small></button><div class="pbody"><div class="pin"><div class="pim">${[...x.by[field]].map(([pn, v]) => projRow(x, field, pn, v, entries)).join('')}</div></div></div></section>`).join('') || '<p class="mute">Chưa có.</p>';
  sheet(title, `${rows}`);
  document.querySelectorAll('#sheet .phead').forEach(b => b.onclick = () => slideToggle(b));
  document.querySelectorAll('#sheet .prow').forEach(b => b.onclick = () => slideToggle(b));
}
const lastTouch = (p, entries) => entries.reduce((m, e) => e.projectId === p.id ? Math.max(m, e.updatedAt || 0) : m, p.updatedAt || 0);
function balances(projects, entries) {
  return projects.map(p => { const es = entries.filter(e => e.projectId === p.id), out = sum(es), back = sum(es, 'thu'); return { p, out, back, left: out - back }; }).filter(x => x.out > 0);
}
let projReturn = null;
function goProject(id) {
  const s = $('#sheet');
  projReturn = sheetCur ? { redo: sheetCur, y: s.scrollTop, stack: sheetStack.slice() } : null;
  s.close(); current = id; openGroups.clear(); render(); scrollTo(0, 0);
}
// rời trang dự án: nếu vào từ một bảng (Chi tiết, Thu về...) thì mở lại đúng bảng đó
async function leaveProject() {
  const r = projReturn; projReturn = null;
  current = null; await render();
  if (!r) return;
  popping = true;
  try { await r.redo(); } catch {}
  popping = false;
  sheetStack = r.stack; $('#sheet').scrollTop = r.y; syncHistory();
}
function recoverSheet(projects, entries) {
  navView(() => recoverSheet(lastData.projects, lastData.entries));
  const rows = projects.map(p => { const es = entries.filter(e => e.projectId === p.id), out = sum(es), back = sum(es, 'thu'); return { p, out, back, left: out - back }; }).filter(x => x.out > 0);
  const open = rows.filter(x => x.left > 0).sort((a, b) => b.left - a.left), done = rows.filter(x => x.left <= 0).sort((a, b) => a.left - b.left);
  const line = x => `<button type="button" class="row" data-go="${esc(x.p.id)}"><span><b>${esc(x.p.name)}</b><small>Góp ${vnd(x.out)}<br>Đã thu ${vnd(x.back)}</small></span><span><b class="money">${x.left > 0 ? vnd(x.left) : signed(-x.left)}</b><small>${x.left > 0 ? 'còn chưa thu' : x.left === 0 ? 'vừa đủ gốc' : 'lời'}</small></span></button>`;
  const sec = (t, a, tone) => `<section class="pblk"><div class="sumline"><span>${t}</span><b class="money">${a.length} dự án</b></div>${a.map(line).join('') || '<p class="mute">Không có.</p>'}</section>`;
  const sum2 = open.reduce((n, x) => n + x.left, 0);
  const box = sheet('Thu về theo dự án', `<p class="mute tabnote">Dự án chưa thu đủ gốc còn tổng <b>${vnd(sum2)}</b> đang nằm trong đất.</p>${rows.length ? sec('Chưa thu hết gốc', open) + sec('Đã thu đủ gốc', done) : '<p class="mute">Chưa có khoản góp vốn nào của ' + ME + '.</p>'}`);
  document.querySelectorAll('#sheet [data-go]').forEach(b => b.onclick = () => goProject(b.dataset.go));
}
let detailKey = 'done';
function detailSheet(projects, entries, startTab) {
  navView(() => detailSheet(lastData.projects, lastData.entries, detailKey));
  const total = sum(entries), people = peopleStats(projects, entries);
  const tabs = [
    ['done', 'Hoàn vốn'],
    ['active', 'Đang góp'],
    ['project', 'Theo dự án'],
    ['got', 'Đã nhận', 'Tiền mỗi người đã nhận: từ phần bạn góp và từ tiền bạn chuyển tiếp.', 'nhan'],
    ['gave', 'Đã góp', 'Tiền mỗi người đã góp cho bạn.', 'gop'],
    ['paid', 'Đã trích', 'Tiền Thắng BL đã trích lại cho từng người từ các lần chia tiền.', 'nhan'],
    ['back', 'Chuyển lại', 'Tiền thu về mỗi người đã trả bạn.', 'gop']
  ];
  const body = key => {
    if (key === 'active' || key === 'done') {
      const bl = balances(projects, entries), list = key === 'active' ? bl.filter(x => x.left > 0).sort((a, b) => b.left - a.left) : bl.filter(x => x.left <= 0).sort((a, b) => a.left - b.left);
      const tot = list.reduce((n, x) => n + x.left, 0);
      return `<p class="mute tabnote">${key === 'active' ? 'Dự án chưa thu đủ gốc, tổng số dư <b>' + vnd(tot) + '</b>.' : 'Dự án đã thu về đủ hoặc nhiều hơn vốn đã góp.'}</p>` + (list.map(x => `<button type="button" class="row" data-go="${esc(x.p.id)}"><span><b>${esc(x.p.name)}</b><small>Góp ${vnd(x.out)}<br>Đã thu ${vnd(x.back)}</small></span><span><b class="money">${x.left > 0 ? vnd(x.left) : signed(-x.left)}</b><small>${x.left > 0 ? 'số dư còn lại' : x.left === 0 ? 'vừa đủ gốc' : 'lời'}</small></span></button>`).join('') || '<p class="mute">Chưa có dự án nào.</p>');
    }
    if (key === 'project') {
      const rows = projects.map(p => ({ p, v: sum(entries.filter(e => e.projectId === p.id)) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
      return (rows.map(({ p, v }) => `<button type="button" class="row" data-go="${esc(p.id)}"><span><b>${esc(p.name)}</b><small>${pin(p.place)}</small></span><span><b class="money">${vnd(v)}</b><small>${share(v, total)} tổng vốn</small></span></button>`).join('') || '<p class="mute">Chưa có khoản góp nào.</p>') + `<div class="sumline"><span>Tổng cộng</span><b class="money">${vnd(total)}</b></div>`;
    }
    const [, , note, vai] = tabs.find(t => t[0] === key);
    const list = people.filter(x => x[key] > 0).sort((a, b) => b[key] - a[key]), all = list.reduce((n, x) => n + x[key], 0);
    return `<p class="mute tabnote">${note}</p>` + (list.map(x => { const pc = all ? Math.min(100, Math.round(x[key] / all * 100)) : 0; return `<div class="pcard"><div class="pc1"><span class="pcname">${who(x.label, vai)}</span><b class="money">${vnd(x[key])}</b></div><div class="pc2"><span class="pcshare">${share(x[key], all)}</span><span class="meter"><i style="width:${pc}%"></i></span></div><ul class="pcl">${[...x.by[key]].map(([n, v]) => `<li><span>${esc(n)}</span><b class="money">${vnd(v)}</b></li>`).join('')}</ul></div>`; }).join('') || '<p class="mute">Chưa có dữ liệu.</p>') + `<div class="sumline"><span>Tổng cộng</span><b class="money">${vnd(all)}</b></div>`;
  };
  const s = sheet('Chi tiết', `<div class="tabs" role="tablist">${tabs.map(([k, label], n) => `<button type="button" role="tab" class="tab${n ? '' : ' on'}" data-tab="${k}">${label}</button>`).join('')}</div><div id="tabbody"></div>`);
  const show = key => {
    s.querySelectorAll('.tab').forEach(b => { const on = b.dataset.tab === key; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    detailKey = key;
    const box = $('#tabbody'); box.innerHTML = body(key); box.classList.remove('swap'); void box.offsetWidth; box.classList.add('swap');
    box.querySelectorAll('[data-go]').forEach(b => b.onclick = () => goProject(b.dataset.go));
  };
  s.querySelectorAll('.tab').forEach(b => b.onclick = () => show(b.dataset.tab));
  show(tabs.some(t => t[0] === startTab) ? startTab : tabs[0][0]);
}

function sheet(title, body) {
  const s = $('#sheet');
  if (s._ct) { sheetStack = []; sheetCur = null; }
  if (s.open && !popping && sheetCur) sheetStack.push({ redo: sheetCur, y: s.scrollTop, open: [...s.querySelectorAll('.prow')].map((r, i) => r.classList.contains('open') ? i : -1).filter(i => i >= 0) });
  sheetCur = pendingView; pendingView = null;
  clearSwipe();
  s.innerHTML = `<div class="bar"><h2>${title}</h2><button type="button" id="close">Đóng</button></div>${body}`;
  s.classList.remove('detail');
  if (s._ct) { clearTimeout(s._ct); s._ct = 0; s.classList.remove('closing'); }
  if (!s.open) s.showModal();
  $('#close').onclick = () => s.close();
  bindNames(s);
  syncHistory();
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
  sheet(old ? 'Sửa dự án' : 'Dự án mới', `<form><label>Loại dự án<select name="role"><option value="gop">${ME} góp cho người khác</option><option value="chu"${p.role === 'chu' ? ' selected' : ''}>${ME} đứng chính (nhận góp)</option><option value="tg"${p.role === 'tg' ? ' selected' : ''}>${ME} góp + gom vốn người khác góp chung cho người nhận</option></select></label>${field('Tên dự án', 'name', p.name, 'required')}${field('Ngày dự án', 'date', old ? p.date : today(), 'type="date"')}${field('Vị trí', 'place', p.place)}${field('Link Google Maps (dán link ghim)', 'map', p.map, 'inputmode="url" autocapitalize="off" autocorrect="off" placeholder="https://maps.app.goo.gl/..."')}<div id="holder">${field('Người nhận tiền', 'holder', p.holder)}</div>${field('Tổng vốn cả nhóm (₫, gồm cả phần tôi)', 'groupTotal', money(p.groupTotal), 'inputmode="numeric"')}<section class="partners"><h3>Chia lời cho người góp cùng</h3><p class="mute">Khai báo người nhận tiền của Thắng BL và % của họ khi dự án chia tiền. Phần còn lại Thắng BL giữ.</p><div id="prows"></div><button type="button" id="padd">＋ Thêm người</button><p id="pkeep" class="mute"></p><button type="button" id="pauto">Tính % theo số tiền đã góp</button></section>${note(p.note)}${actions(old)}</form>`);
  const prow = (name = '', pct = '') => {
    const d = document.createElement('div'); d.className = 'prow';
    d.innerHTML = `<input class="pn" placeholder="Tên người" value="${esc(name)}"><input class="pp" inputmode="decimal" placeholder="%" value="${esc(pct)}"><button type="button" aria-label="Xóa người này">×</button>`;
    d.querySelector('button').onclick = () => { d.remove(); keep(); };
    d.querySelector('.pp').oninput = keep;
    $('#prows').append(d); bindNames(d);
  };
  const readP = () => [...document.querySelectorAll('.prow')].map(d => ({ name: d.querySelector('.pn').value.trim(), pct: Number(String(d.querySelector('.pp').value).replace(',', '.')) || 0 })).filter(x => x.name || x.pct);
  const keep = () => { const left = 100 - readP().reduce((n, x) => n + x.pct, 0); $('#pkeep').textContent = readP().length ? `${ME} giữ ${left.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%` + (left < 0 ? ' (tổng vượt 100%)' : '') : ''; $('#pkeep').style.color = left < 0 ? '#a8322a' : ''; };
  (p.partners || []).forEach(x => prow(x.name, String(x.pct)));
  keep();
  $('#padd').onclick = () => { prow(); document.querySelector('.prow:last-child .pn').focus(); keep(); };
  $('#pauto').onclick = async () => {
    const es = old ? (await all('entries')).filter(e => e.projectId === p.id) : [], r = splitShares(es, 100000, { ...p, partners: [] });
    if (!r.shares.length) return toast('Chưa có người góp cùng để tính');
    $('#prows').innerHTML = ''; r.shares.forEach(x => prow(x.name, String(x.amount / 1000))); keep();
  };
  const role = $('[name=role]'), showHolder = () => { $('#holder').hidden = role.value === 'chu'; };
  role.onchange = showHolder; showHolder();
  const g = $('[name=groupTotal]');
  g.oninput = () => { g.value = money(g.value); };
  onSave(async f => { const partners = readP(); if (partners.some(x => !x.name || x.pct <= 0)) throw new Error('mỗi người cần có tên và % lớn hơn 0'); if (partners.reduce((n, x) => n + x.pct, 0) > 100) throw new Error('tổng % vượt 100'); f.partners = partners; if (f.map.trim() && !/https:\/\//.test(f.map)) throw new Error('link bản đồ phải bắt đầu bằng https://'); if (f.role === 'chu') f.holder = ''; f.groupTotal = Number(f.groupTotal.replace(/\D/g, '')); const id = p.id || uid(); await write(s => s('projects').put({ ...p, ...f, id, updatedAt: Date.now() })); current = id; });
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

async function entrySheet(p, old, existing = []) {
  const pe = (await all('entries')).filter(x => x.projectId === p.id && x.id !== old?.id);
  const owner = pooled(p.role), main = p.role === 'chu';
  const e = old || { date: today(), type: main ? 'nhan' : 'gop', holder: main ? '' : p.holder };
  let keep = [...existing], added = [], busy = false;
  sheet(old ? 'Sửa giao dịch' : 'Giao dịch mới', `<form><label>Loại<select name="type"><option value="nhan"${e.type === 'nhan' ? ' selected' : ''}>Người khác góp cho ${ME}, ${ME} chuyển tiếp</option><option value="gop"${(e.type || 'gop') === 'gop' ? ' selected' : ''}>${ME} góp vốn</option><option value="thu"${e.type === 'thu' ? ' selected' : ''}>Thu về (chia lãi, bán đất)</option><option value="hd"${e.type === 'hd' ? ' selected' : ''}>Hợp đồng</option></select></label><div id="hd">${field('Tên / số hợp đồng', 'title', e.title)}</div>${field('Số tiền (₫)', 'amount', e.amount ? e.amount.toLocaleString('vi-VN') : '', 'required inputmode="numeric"')}${field('Ngày', 'date', e.date, 'type="date" required')}${field('Người nhận / người chuyển', 'holder', e.holder)}<div id="split"><label class="chk"><input type="checkbox" name="split"${old ? (old.shares?.length ? ' checked' : '') : ' checked'}> Trích lại cho người góp cùng theo tỷ lệ</label><div id="splitprev" class="infotext"></div></div><div id="to">${field('Chuyển tiếp cho (người nhận cuối)', 'to', e.to ?? (old && p.role !== 'tg' ? '' : p.holder))}</div>${note(e.note)}<label>Ảnh chứng từ / hợp đồng (chọn được nhiều ảnh)<input type="file" id="files" accept="image/*" multiple></label><div class="thumbs" id="picked"></div>${actions(old)}</form>`);
  const amount = $('[name=amount]');
  amount.oninput = () => { amount.value = money(amount.value); refreshSplit(); };
  $('[name=split]').onchange = () => refreshSplit();
  const type = $('[name=type]');
  const refreshSplit = () => {
    const amt = Number(amount.value.replace(/\D/g, '')), box = $('#splitprev'), chk = $('[name=split]'), r = splitShares(pe, amt, p);
    chk.disabled = !r.shares.length;
    box.hidden = !chk.checked || !r.shares.length;
    box.innerHTML = r.shares.length ? `<b>${ME}</b> giữ ${vnd(r.mine)} (${(r.myRatio * 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%)<br>` + r.shares.map(x => `${who(x.name, 'nhan')} nhận lại ${vnd(x.amount)} (${share(x.amount, amt)})`).join('<br>') : '';
    if (!r.shares.length) $('#split label').lastChild.textContent = ' Chưa có người góp cùng để trích lại';
  };
  const toggle = () => { const hd = type.value === 'hd'; $('#hd').hidden = !hd; amount.closest('label').hidden = hd; amount.required = !hd; $('#to').hidden = type.value !== 'nhan'; $('#split').hidden = type.value !== 'thu'; refreshSplit(); };
  const holder = $('[name=holder]'), label = holder.closest('label').firstChild;
  const names = () => {
    const nhan = type.value === 'nhan';
    label.textContent = nhan ? 'Người góp' : 'Người nhận / người chuyển';
    holder.required = nhan;
  };
  type.onchange = () => {
    if (!old) holder.value = type.value === 'nhan' || main ? '' : p.holder || '';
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
    const row = { id, type: f.type, projectId: p.id, title: f.title, amount: f.type === 'hd' ? 0 : Number(f.amount.replace(/\D/g, '')), date: f.date, holder: f.holder, to: f.type === 'nhan' ? f.to : '', note: f.note, updatedAt: Date.now() };
    if (f.type === 'thu' && f.split) { const r = splitShares(pe, row.amount, p); if (r.shares.length) row.shares = r.shares; }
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
  const [projects, entries, images, names] = await Promise.all(STORES.map(all));
  const parts = [`{"app":"sodat","version":1,"projects":${JSON.stringify(projects)},"entries":${JSON.stringify(entries)},"names":${JSON.stringify(names)},"images":[`];
  for (const [n, i] of images.entries()) parts.push((n ? ',' : '') + JSON.stringify({ ...i, data: await toBase64(i) }));
  parts.push(']}');
  return new File(parts, `so-dat-${today()}.json`, { type: 'application/json' });
}

const csvCell = v => { v = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
const toCsv = (rows, extra = []) => {
  const keys = [...new Set([...extra, ...rows.flatMap(r => Object.keys(r))])];
  return '\ufeff' + [keys, ...rows.map(r => keys.map(k => r[k]))].map(r => r.map(csvCell).join(',')).join('\r\n');
};
async function makeZipBackup() {
  const [projects, entries, images, names] = await Promise.all(STORES.map(all));
  const safe = t => String(t || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '-').replace(/^\.+/, '').slice(0, 40).trim() || 'du-an';
  const ext = t => ({ 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic' }[t] || 'jpg');
  const files = [], photoOf = new Map(), list = images.map((i, n) => {
    const e = entries.find(x => x.id === i.entryId), p = projects.find(x => x.id === e?.projectId || infos(x).some(t => t.id === i.entryId));
    const name = `anh/${safe(p?.name)}/${safe(e ? e.date : infos(p || {}).find(t => t.id === i.entryId)?.title)}_${n + 1}.${ext(i.type)}`;
    files.push({ name, data: i.data });
    photoOf.set(i.entryId, [...(photoOf.get(i.entryId) || []), name]);
    const { data, ...meta } = i;
    return { ...meta, file: name };
  });
  const json = JSON.stringify({ app: 'sodat', version: 1, exportedAt: new Date().toISOString(), counts: { projects: projects.length, entries: entries.length, images: images.length, names: names.length }, projects, entries, names, images: list });
  const pname = new Map(projects.map(p => [p.id, p.name]));
  const read = [
    { name: 'doc-duoc/du-an.csv', data: new TextEncoder().encode(toCsv(projects.map(p => ({ ...p, photos: infos(p).flatMap(t => photoOf.get(t.id) || []).join(' | ') })), ['id', 'name'])) },
    { name: 'doc-duoc/cac-khoan.csv', data: new TextEncoder().encode(toCsv(entries.map(e => ({ projectName: pname.get(e.projectId), ...e, photos: (photoOf.get(e.id) || []).join(' | ') })), ['projectName', 'date', 'type', 'amount'])) },
    { name: 'doc-duoc/so-ten.csv', data: new TextEncoder().encode(toCsv(names, ['name', 'note'])) },
    { name: 'doc-duoc/DOC-TOI.txt', data: new TextEncoder().encode(`Sổ Đất - sao lưu ngày ${today()}\r\n${projects.length} dự án, ${entries.length} khoản, ${images.length} ảnh, ${names.length} tên.\r\n\r\ndata.json: toàn bộ dữ liệu, dùng để khôi phục vào app.\r\nanh/: ảnh chứng từ, mỗi dự án một thư mục.\r\ndoc-duoc/: bản CSV mở được bằng Excel để xem lại.\r\n`) },
  ];
  files.unshift({ name: 'data.json', data: new TextEncoder().encode(json) }, ...read);
  const file = new File(makeZip(files), `so-dat-${today()}.zip`, { type: 'application/zip' });
  // tự kiểm tra: đọc lại ZIP vừa tạo, đối chiếu số lượng và từng ảnh
  const back = await readBackup(file);
  const same = (x, y) => x.byteLength === y.byteLength && crc32(new Uint8Array(x)) === crc32(new Uint8Array(y));
  if (back.projects.length !== projects.length || back.entries.length !== entries.length || back.names.length !== names.length || back.images.length !== images.length || !back.images.every((im, k) => same(im.data, images[k].data))) throw new Error('kiểm tra file sao lưu không khớp');
  file.summary = `${projects.length} dự án, ${entries.length} khoản, ${images.length} ảnh, ${names.length} tên`;
  return file;
}

// Đọc file ZIP hoặc JSON, trả về dữ liệu có ảnh dạng ArrayBuffer
async function readBackup(file) {
  const buf = await file.arrayBuffer();
  const zip = new Uint8Array(buf, 0, 2).join() === '80,75' ? await readZip(buf) : null;
  if (zip && !zip.has('data.json')) throw new Error('ZIP không có data.json');
  const d = JSON.parse(new TextDecoder().decode(zip ? zip.get('data.json') : buf));
  if (!Array.isArray(d.images)) throw new Error('không phải file sao lưu Sổ Đất');
  d.names = Array.isArray(d.names) ? d.names.filter(n => n && typeof n.id === 'string' && typeof n.name === 'string') : [];
  d.images = d.images.map(({ file: name, data, ...i }) => {
    const raw = zip ? zip.get(name) : Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer;
    if (!raw) throw new Error('thiếu ảnh trong file sao lưu');
    return { ...i, type: i.type || 'image/jpeg', data: raw };
  });
  return d;
}

async function restore(file, replace) {
  const d = await readBackup(file);
  if (d.app !== 'sodat' || !STORES.every(s => Array.isArray(d[s]) && d[s].every(r => typeof r.id === 'string'))) throw new Error('không phải file sao lưu Sổ Đất');
  if (!d.entries.every(e => Number.isFinite(e.amount) && typeof e.date === 'string')) throw new Error('dữ liệu lần góp bị hỏng');
  const mineProjects = await all('projects'), haveNames = new Set((await all('names')).map(n => nameKey(n.name)));
  const mine = new Map([...mineProjects, ...await all('entries')].map(r => [r.id, r.updatedAt]));
  await write(s => {
    if (replace) STORES.forEach(n => s(n).clear());
    // Gộp: bản sửa mới hơn được giữ; ảnh đi theo lần góp được cập nhật
    const newer = r => replace || !mine.has(r.id) || (r.updatedAt || 0) > (mine.get(r.id) || 0);
    d.names.forEach(n => { if (replace || !haveNames.has(nameKey(n.name))) s('names').put(n); });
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
  sheet('Sao lưu & khôi phục', `<form><p class="mute">File sao lưu (ZIP hoặc JSON) gồm dự án, các khoản góp, thu về và ảnh chứng từ. File không được mã hóa, hãy cất ở nơi riêng tư.</p><button type="button" class="primary" id="makezip">Tạo file ZIP (ảnh riêng từng file)</button><button type="button" id="make">Tạo file JSON</button><button type="button" class="primary" id="save" hidden>Lưu file vào máy</button><label>Nhập từ file ZIP hoặc JSON<input type="file" id="import" accept=".zip,.json,application/zip,application/json"></label><button type="button" id="merge">Gộp với dữ liệu hiện có</button><button type="button" class="danger" id="replace">Ghi đè toàn bộ</button><label>Giao diện<select id="skin"><option value="a">Mới (Giấy mịn)</option><option value="old">Cũ (nổi khối)</option></select></label></form>`);
  $('#skin').value = applySkin(); $('#skin').onchange = e => applySkin(e.target.value);
  $('#sheet form').onsubmit = e => e.preventDefault();
  let backup;
  const create = fn => async () => {
    backup = null; $('#save').hidden = true;
    try { toast('Đang tạo file…'); backup = await fn(); $('#save').hidden = false; toast('Đã kiểm tra đủ' + (backup.summary ? ': ' + backup.summary : '') + '. Bấm "Lưu file vào máy"'); }
    catch (e) { toast('Không tạo được file sao lưu: ' + (e.message || '')); }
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

async function openItem(pid, eid) {
  const [ps, es, ims] = await Promise.all([all('projects'), all('entries'), all('images')]);
  const p = ps.find(x => x.id === pid), e = es.find(x => x.id === eid);
  if (!p || !e) return;
  const back = curOrigin;
  entryDetail(p, e, ims.filter(i => i.entryId === e.id), back);
}

// ===== Vuốt cạnh màn hình / nút Back của máy để quay lại =====
// Mỗi lớp đang mở (dự án, bảng, xem ảnh) tương ứng một mục lịch sử; Back đóng lớp trên cùng.
let hdepth = 0, hsilent = 0, lastPop = 0;
const layerCount = () => (current ? 1 : 0) + ($('#sheet').open ? 1 + sheetStack.length : 0) + ($('#viewer').open ? 1 : 0);
function syncHistory() {
  const target = layerCount();
  while (hdepth < target) { try { history.pushState({ sodat: ++hdepth }, ''); } catch { return; } }
  if (hdepth > target) { const n = hdepth - target; hdepth = target; hsilent++; history.go(-n); }
}
window.addEventListener('popstate', () => {
  lastPop = Date.now();
  if (hsilent) { hsilent--; return; }
  if (hdepth > 0) hdepth--;
  const v = $('#viewer'), s = $('#sheet');
  if (v.open) v.close();
  else if (s.open) {
    if (sheetStack.length && !s._ct) {
      const it = sheetStack.pop(); popping = true;
      Promise.resolve(it.redo()).catch(() => {}).then(() => {
        popping = false;
        s.querySelectorAll('.prow').forEach((r, i) => { if (it.open.includes(i) && r.nextElementSibling) { r.classList.add('open'); r.setAttribute('aria-expanded', true); r.nextElementSibling.classList.add('open'); } });
        s.scrollTop = it.y;
      });
    } else s.close();
  }
  else if (current) leaveProject();
});
document.addEventListener('close', e => { if (e.target.id === 'sheet') { sheetStack = []; sheetCur = null; pendingView = null; } setTimeout(syncHistory, 0); }, true);
const _show = HTMLDialogElement.prototype.showModal;
HTMLDialogElement.prototype.showModal = function () { const r = _show.apply(this, arguments); syncHistory(); return r; };
const _render = render;
let prevCur = null, homeY = 0, anchor = null;
render = async function () {
  const before = prevCur, wasHome = !before;
  if (wasHome) {
    homeY = scrollY;
    const card = current && document.querySelector(`[data-id="${CSS.escape(current)}"]`);
    anchor = card ? { id: current, top: card.getBoundingClientRect().top } : (anchor && anchor.id === current ? anchor : null);
  }
  const r = await _render.apply(this, arguments);
  syncHistory(); clearSwipe();
  if (before !== current) {
    const v = $('#view'), t = $('#top');
    const dir = current ? 'fwd' : 'back';
    [v, t].forEach(el => { if (!el) return; el.classList.remove('vfwd', 'vback'); void el.offsetWidth; el.classList.add(dir === 'fwd' ? 'vfwd' : 'vback'); });
    if (!current) {
      const card = anchor && document.querySelector(`[data-id="${CSS.escape(anchor.id)}"]`);
      if (card) { scrollTo(0, scrollY + card.getBoundingClientRect().top - anchor.top); card.classList.remove('pulse'); void card.offsetWidth; card.classList.add('pulse'); }
      else scrollTo(0, homeY);
    }
  }
  prevCur = current;
  return r;
};
// Cử chỉ vuốt cạnh (hai bên): màn trên cùng chạy theo ngón tay, thả quá ngưỡng thì quay lại
let sw = null;
const EDGE = 44, COMMIT = 80;
function swipeTargets() {
  if ($('#viewer').open) return [$('#viewer')];
  if ($('#sheet').open) return [$('#sheet')];
  if (current) return [$('#top'), $('#view')];
  return [];
}
function setSwipe(els, d) {
  const p = Math.min(1, Math.abs(d) / innerWidth), x = d * 0.85;
  els.forEach(el => { if (!el) return; el.style.transition = 'none'; el.style.transform = `translate3d(${x}px,0,0)`; el.style.opacity = String(1 - p * 0.25); el.style.willChange = 'transform'; });
}
function clearSwipe() {
  document.querySelectorAll('#top,#view,#sheet,#viewer').forEach(el => { el.style.transition = ''; el.style.transform = ''; el.style.opacity = ''; el.style.willChange = ''; });
}
addEventListener('touchstart', e => {
  const t = e.touches[0];
  const side = e.touches.length === 1 ? (t.clientX < EDGE ? 1 : t.clientX > innerWidth - EDGE ? -1 : 0) : 0;
  const els = side && hdepth > 0 ? swipeTargets() : [];
  sw = els.length ? { x: t.clientX, y: t.clientY, at: Date.now(), side, els, on: false } : null;
  // chặn cử chỉ vuốt-lùi mặc định của iPhone (tránh lùi hai lần và hiện trang trắng)
  if (sw && (t.clientX < 22 || t.clientX > innerWidth - 22) && e.cancelable) e.preventDefault();
}, { passive: false });
addEventListener('touchmove', e => {
  if (!sw) return;
  const t = e.touches[0], dx = (t.clientX - sw.x) * sw.side, dy = Math.abs(t.clientY - sw.y);
  if (!sw.on) { if (dy > 24 && dy > dx) { sw = null; return; } if (dx < 8) return; sw.on = true; }
  if (e.cancelable) e.preventDefault();
  sw.dx = Math.max(0, dx);
  setSwipe(sw.els, sw.dx * sw.side);
}, { passive: false });
function endSwipe() {
  if (!sw) return; const s = sw; sw = null;
  if (!s.on) return;
  if (s.dx >= COMMIT && lastPop < s.at && hdepth > 0) {
    history.back();                      // lùi ngay, hiệu ứng đóng do màn hình tự chạy
    setTimeout(clearSwipe, 450);
  } else if (s.dx >= COMMIT) clearSwipe();
  else {
    s.els.forEach(el => { if (!el) return; el.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1), opacity .22s'; el.style.transform = 'translate3d(0,0,0)'; el.style.opacity = '1'; });
    setTimeout(clearSwipe, 260);
  }
}
addEventListener('touchend', endSwipe, { passive: true });
addEventListener('touchcancel', endSwipe, { passive: true });
