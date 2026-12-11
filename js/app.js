// js/app.js — logika RekapQ (tampilan HP)
// Membutuhkan: js/parser.js (normalizeText, parseTanggal)

const STORAGE_KEY = "orders";
const PAGES = ["app", "info"];
const HOUR = 3600000;
const NEXT = { belum: "proses", proses: "selesai", selesai: "belum" };
const LABEL = { belum: "⏳ Belum", proses: "🔄 Proses", selesai: "✅ Selesai" };

// localStorage yang aman (tidak error jika diblokir browser)
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} },
  del(k) { try { localStorage.removeItem(k); } catch (_) {} }
};

let data = [];
let activeTab = ["belum", "proses", "selesai"].includes(store.get("activeStatusTab")) ? store.get("activeStatusTab") : "belum";
let sortMode = store.get("sortMode") === "manual" ? "manual" : "deadline";
let undoItem = null, undoIndex = -1, toastTimer = null, editingId = null;

const $ = (sel) => document.querySelector(sel);

// =====================================================
// UTIL
// =====================================================
function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }

function escapeHtml(v) {
  return String(v ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[m]));
}

function statusOf(x) { return x.progress === "proses" || x.progress === "selesai" ? x.progress : "belum"; }

function dayStatus(date) {
  if (!date) return "";
  const n = new Date();
  const a = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  const b = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const d = Math.round((b - a) / 86400000);
  return d === 0 ? "today" : d === 1 ? "tomorrow" : d === 2 ? "h2" : "";
}

function realtimeBadge(date) {
  const diff = date - new Date(), h = diff / HOUR;
  if (diff <= 0) return '<span class="tag red">⛔ LEWAT</span>';
  if (h <= 1) return '<span class="tag red">🚨 &lt;1 JAM</span>';
  if (h <= 3) return '<span class="tag red">⚠️ &lt;3 JAM</span>';
  if (h <= 6) return '<span class="tag orange">⏰ &lt;6 JAM</span>';
  return "";
}

function countdown(date) {
  const diff = date - new Date();
  if (diff <= 0) return "terlewat";
  const day = Math.floor(diff / 86400000), h = Math.floor(diff % 86400000 / HOUR), m = Math.floor(diff % HOUR / 60000);
  return day ? `${day} hari ${h} jam lagi` : h ? `${h} jam ${m} menit lagi` : `${m} menit lagi`;
}

// Format ringkas: "Kam, 11 Des 2026 · 15:30"
function formatDeadline(info) {
  const opt = { weekday: "short", day: "numeric", month: "short", year: "numeric" };
  const d = info.date.toLocaleDateString("id-ID", opt);
  if (!info.hasTime) return d;
  return d + " · " + info.date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }).replace(".", ":");
}

// =====================================================
// DATA
// =====================================================
function save() {
  data.forEach((x, i) => (x.order = i));
  store.set(STORAGE_KEY, JSON.stringify(data));
}

function loadData() {
  let raw = [];
  try { raw = JSON.parse(store.get(STORAGE_KEY) || "[]"); } catch (_) {}
  data = (Array.isArray(raw) ? raw : []).map((x, i) => ({
    id: x.id || genId(),
    text: x.text || "",
    progress: statusOf(x),
    note: x.note || "",
    order: x.order ?? i
  }));
}

function analyze() { return new Map(data.map((x) => [x.id, parseTanggal(x.text)])); }

function sortedAll(dates = analyze()) {
  if (sortMode === "manual") return [...data];
  return [...data].sort((a, b) => {
    const sa = a.progress === "selesai", sb = b.progress === "selesai";
    if (sa !== sb) return sa ? 1 : -1;
    const da = dates.get(a.id), db = dates.get(b.id);
    if (da && !db) return -1;
    if (!da && db) return 1;
    if (!da && !db) return 0;
    return da.date - db.date;
  });
}

function setSortMode(mode) {
  sortMode = mode;
  store.set("sortMode", mode);
  $("#sortMode").value = mode;
}

// =====================================================
// AKSI
// =====================================================
function tambah() {
  const input = $("#input");
  let added = 0, dup = 0;
  input.value.split("\n").forEach((line) => {
    const clean = line.trim();
    if (!clean) return;
    const norm = normalizeText(clean);
    if (data.some((x) => normalizeText(x.text) === norm)) { dup++; return; }
    data.unshift({ id: genId(), text: clean, progress: "belum", note: "", order: 0 });
    added++;
  });
  if (!added && !dup) { input.focus(); return; }
  if (added) { setTab("belum", false); input.value = ""; autosizeInput(); }
  save(); render();
  dlgAdd.close();
  showPage("app");
  if (wideMQ.matches) $("#input").focus();
  const parts = [];
  if (added) parts.push(`✅ ${added} order ditambahkan`);
  if (dup) parts.push(`ℹ️ ${dup} duplikat diabaikan`);
  showToast(parts.join(" • "));
}

function hapus(id) {
  const i = data.findIndex((x) => x.id === id);
  if (i < 0) return;
  undoItem = { ...data[i] };
  undoIndex = i;
  data.splice(i, 1);
  save(); render();
  showToast("Order dihapus.", { undo: true, ms: 5000 });
}

function undoDelete() {
  if (!undoItem) return;
  data.splice(Math.min(undoIndex, data.length), 0, undoItem);
  undoItem = null;
  save(); render(); hideToast();
}

function hapusSemuaData() {
  if (!data.length) { showToast("Tidak ada data untuk dihapus."); return; }
  if (!confirm("Hapus SEMUA data order? Semua status Belum, Proses, dan Selesai akan dihapus.")) return;
  data = [];
  store.del(STORAGE_KEY);
  render();
  showToast("Semua data dihapus.");
}

function cycleProgress(id) {
  const x = data.find((a) => a.id === id);
  if (!x) return;
  x.progress = NEXT[statusOf(x)];
  save(); render();
  showToast(`Dipindah ke ${x.progress === "belum" ? "Belum" : x.progress === "proses" ? "Proses" : "Selesai"}.`, { ms: 1800 });
}

// Urutan manual: bekukan urutan yang sedang tampil, lalu tukar dengan tetangga yang terlihat
function moveManual(id, dir) {
  if (sortMode !== "manual") {
    data = sortedAll();
    setSortMode("manual");
    showToast("Mode urutan: Manual.");
  }
  const vis = visibleList(analyze()).map((x) => x.id);
  const pos = vis.indexOf(id), target = vis[pos + dir];
  if (pos < 0 || !target) return;
  const a = data.findIndex((x) => x.id === id), b = data.findIndex((x) => x.id === target);
  [data[a], data[b]] = [data[b], data[a]];
  save(); render();
}

// ---------- Sheet tambah & edit ----------
const dlgAdd = $("#dlgAdd");
const dlgEdit = $("#dlgEdit");

// Layar lebar = versi web (form di sidebar). Layar kecil = versi HP (form di sheet bawah).
const wideMQ = window.matchMedia("(min-width: 900px)");

function placeAddForm() {
  const form = $("#addForm");
  if (wideMQ.matches) {
    if (dlgAdd.open) dlgAdd.close();
    $("#sideSlot").appendChild(form);
  } else {
    $(".sheet-slot").appendChild(form);
  }
  form.classList.toggle("in-side", wideMQ.matches);
  autosizeInput();
}

// Di web kolom tambah berupa bar satu baris yang tumbuh sesuai isi
const PH_HP = $("#input").placeholder;
const PH_WEB = "Tulis order + deadline, mis. “Servis motor besok jam 09.00”";

function autosizeInput() {
  const el = $("#input");
  el.rows = wideMQ.matches ? 1 : 6;
  el.placeholder = wideMQ.matches ? PH_WEB : PH_HP;
  if (!wideMQ.matches) { el.style.height = ""; return; }
  el.style.height = "auto";
  el.style.height = Math.min(el.scrollHeight + 2, 168) + "px";
}

function openAdd() {
  if (wideMQ.matches) {
    showPage("app");
    $("#input").focus();
    return;
  }
  dlgAdd.showModal();
  $("#input").focus();
}

function openEdit(id) {
  const x = data.find((a) => a.id === id);
  if (!x) return;
  editingId = id;
  $("#editText").value = x.text;
  $("#editNote").value = x.note || "";
  dlgEdit.showModal();
}

function saveEdit() {
  const x = data.find((a) => a.id === editingId);
  const text = $("#editText").value.trim();
  if (!x || !text) { $("#editText").focus(); return; }
  const norm = normalizeText(text);
  if (data.some((a) => a.id !== x.id && normalizeText(a.text) === norm)) {
    showToast("⚠️ Order dengan isi yang sama sudah ada.");
    return;
  }
  x.text = text;
  x.note = $("#editNote").value.trim();
  save(); render();
  dlgEdit.close();
}

// =====================================================
// RENDER
// =====================================================
function visibleList(dates) {
  const q = normalizeText($("#search").value);
  return sortedAll(dates).filter((x) =>
    statusOf(x) === activeTab && (!q || normalizeText(x.text).includes(q) || normalizeText(x.note).includes(q))
  );
}

function cardHTML(d, info) {
  const open = d.progress !== "selesai";
  const day = open ? dayStatus(info?.date) : "";
  const urgent = open && info && info.date - new Date() <= HOUR;
  const dayTag = day === "today" ? '<span class="tag red">🔴 HARI INI</span>'
    : day === "tomorrow" ? '<span class="tag orange">🟠 BESOK</span>'
    : day === "h2" ? '<span class="tag blue">🔵 H-2</span>' : "";
  const tags = dayTag + (open && info ? realtimeBadge(info.date) : "");

  const meta = info
    ? `<span class="when">${escapeHtml(formatDeadline(info))}</span>${open ? `<span class="left"><span class="countdown">${escapeHtml(countdown(info.date))}</span></span>` : ""}`
    : '<span class="when warn">⚠️ Deadline tidak terdeteksi</span>';

  const manual = sortMode === "manual"
    ? '<button data-act="up" aria-label="Naik">▲</button><button data-act="down" aria-label="Turun">▼</button>' : "";

  return `
  <article class="order ${d.progress} ${day} ${urgent ? "urgent" : ""}" data-id="${escapeHtml(d.id)}">
    <div class="tags">${tags}</div>
    <div class="title">${escapeHtml(d.text)}</div>
    <div class="meta">${meta}</div>
    ${d.note ? `<div class="note">📝 ${escapeHtml(d.note)}</div>` : ""}
    <div class="foot">
      <button class="pill ${d.progress}" data-act="status" aria-label="Ganti status">${LABEL[d.progress]}</button>
      <div class="acts">
        ${manual}
        <button data-act="edit" aria-label="Edit">✏️</button>
        <button data-act="del" class="del" aria-label="Hapus">🗑️</button>
      </div>
    </div>
  </article>`;
}

function render() {
  const dates = analyze();
  const list = visibleList(dates);
  const searching = $("#search").value.trim() !== "";
  $("#output").innerHTML = list.length
    ? '<div class="list-head"><span>Status</span><span>Order</span><span>Deadline</span><span>Sisa waktu</span><span></span></div>'
      + list.map((d) => cardHTML(d, dates.get(d.id))).join("")
    : `<div class="empty">${
        data.length
          ? (searching ? "Tidak ada order yang cocok." : "Tidak ada order di tab ini.")
          : 'Belum ada order.<br><button class="btn btn-primary" data-open="add">＋ Tambah order</button>'
      }</div>`;
  updateTabs();
  updateDashboard(dates);
  renderRail(dates);
}

// Panel samping (hanya tampil di web): progres + deadline terdekat
function renderRail(dates) {
  const total = data.length;
  const done = data.filter((x) => x.progress === "selesai").length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const soon = data
    .filter((x) => x.progress !== "selesai" && dates.get(x.id))
    .sort((a, b) => dates.get(a.id).date - dates.get(b.id).date)
    .slice(0, 5);
  const items = soon.map((x) => {
    const d = dates.get(x.id);
    const cls = d.date < new Date() || dayStatus(d.date) === "today" ? "red" : dayStatus(d.date) === "tomorrow" ? "orange" : "blue";
    return `<li><span class="dot ${cls}"></span><div><b>${escapeHtml(x.text)}</b><small>${escapeHtml(formatDeadline(d))} · ${escapeHtml(countdown(d.date))}</small></div></li>`;
  }).join("");
  $("#rail").innerHTML = `
    <section class="card">
      <h3>Progres</h3>
      <div class="pct">${pct}<small>%</small></div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <p class="muted small">${done} dari ${total} order selesai</p>
    </section>
    <section class="card">
      <h3>Deadline terdekat</h3>
      ${items ? `<ul class="soon">${items}</ul>` : '<p class="muted small">Belum ada deadline aktif.</p>'}
    </section>`;
}

function updateTabs() {
  const c = { belum: 0, proses: 0, selesai: 0 };
  data.forEach((x) => c[statusOf(x)]++);
  Object.keys(c).forEach((k) => ($("#count-" + k).textContent = c[k]));
  $("#navCount").textContent = c.belum + c.proses;
  document.querySelectorAll(".status-tab").forEach((t) => {
    const on = t.dataset.tab === activeTab;
    t.classList.toggle("active", on);
    t.setAttribute("aria-selected", on);
  });
}

function updateDashboard(dates) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tom = new Date(start); tom.setDate(tom.getDate() + 1);
  const end = new Date(start); end.setDate(end.getDate() + 7);
  let over = 0, today = 0, tomorrow = 0, week = 0;

  data.forEach((x) => {
    if (x.progress === "selesai") return;
    const info = dates.get(x.id);
    if (!info) return;
    if (info.date < now) over++;
    const ds = new Date(info.date.getFullYear(), info.date.getMonth(), info.date.getDate());
    if (ds.getTime() === start.getTime()) today++;
    if (ds.getTime() === tom.getTime()) tomorrow++;
    if (ds >= start && ds < end) week++;
  });
  $("#dash-over").textContent = over;
  $("#dash-today").textContent = today;
  $("#dash-tomorrow").textContent = tomorrow;
  $("#dash-week").textContent = week;
}

function setTab(tab, rerender = true) {
  activeTab = tab;
  store.set("activeStatusTab", tab);
  if (rerender) render();
}

// =====================================================
// TOAST
// =====================================================
function showToast(text, { undo = false, ms = 3000 } = {}) {
  $("#toastText").textContent = text;
  $("#toastUndo").style.display = undo ? "" : "none";
  $("#toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { hideToast(); if (undo) undoItem = null; }, ms);
}
function hideToast() { $("#toast").classList.remove("show"); }

// =====================================================
// EVENT
// =====================================================
$("#btnOpenAdd").addEventListener("click", openAdd);
$("#btnTambah").addEventListener("click", tambah);
$("#addCancel").addEventListener("click", () => dlgAdd.close());
$("#input").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.isComposing) return;
  // Ctrl/Cmd+Enter di mana saja; Enter biasa hanya di web (Shift+Enter = baris baru)
  if (e.ctrlKey || e.metaKey || (wideMQ.matches && !e.shiftKey)) { e.preventDefault(); tambah(); }
});
$("#input").addEventListener("input", autosizeInput);

$("#editSave").addEventListener("click", saveEdit);
$("#editCancel").addEventListener("click", () => dlgEdit.close());
$("#editText").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); saveEdit(); } });
[dlgAdd, dlgEdit].forEach((d) => d.addEventListener("click", (e) => { if (e.target === d) d.close(); }));

$("#btnHapusSemua").addEventListener("click", hapusSemuaData);
$("#toastUndo").addEventListener("click", undoDelete);
$("#search").addEventListener("input", render);
$("#sortMode").addEventListener("change", (e) => { setSortMode(e.target.value); render(); });
document.querySelector(".status-tabs").addEventListener("click", (e) => {
  const t = e.target.closest("[data-tab]");
  if (t) setTab(t.dataset.tab);
});

// Tombol di dalam kartu (delegasi)
$("#output").addEventListener("click", (e) => {
  const open = e.target.closest("[data-open='add']");
  if (open) { openAdd(); return; }
  const btn = e.target.closest("[data-act]");
  if (!btn) return;
  const id = btn.closest(".order").dataset.id;
  ({ status: () => cycleProgress(id), up: () => moveManual(id, -1), down: () => moveManual(id, 1), edit: () => openEdit(id), del: () => hapus(id) })[btn.dataset.act]?.();
});

// =====================================================
// HALAMAN, TEMA, JAM
// =====================================================
function showPage(page) {
  if (!PAGES.includes(page)) page = "app";
  document.querySelectorAll(".page").forEach((p) => p.classList.toggle("active", p.id === "page-" + page));
  document.querySelectorAll(".nav-item, .side-link").forEach((b) => b.classList.toggle("active", b.dataset.page === page));
  if (page === "app") render();
  window.scrollTo({ top: 0 });
  history.replaceState(null, "", "#" + page);
}

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-page]");
  if (!el) return;
  e.preventDefault();
  showPage(el.dataset.page);
});

function applyTheme(light) {
  document.documentElement.classList.toggle("light", light);
  document.querySelector('meta[name="theme-color"]').setAttribute("content", light ? "#f1f4f9" : "#0b1220");
}
document.querySelectorAll(".theme-btn").forEach((b) => b.addEventListener("click", () => {
  const light = !document.documentElement.classList.contains("light");
  applyTheme(light);
  store.set("theme", light ? "light" : "dark");
}));

// Pintasan: "/" fokus ke pencarian (desktop)
document.addEventListener("keydown", (e) => {
  if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
  if (!$("#page-app").classList.contains("active")) return;
  e.preventDefault();
  $("#search").focus();
});

function updateClock() {
  const n = new Date();
  const d = n.toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short" });
  const t = n.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }).replace(".", ":");
  document.querySelectorAll(".clock").forEach((el) => (el.textContent = `${d} · ${t}`));
}

// =====================================================
// INIT
// =====================================================
(function init() {
  const saved = store.get("theme");
  applyTheme(saved ? saved === "light" : window.matchMedia?.("(prefers-color-scheme: light)").matches);
  placeAddForm();
  wideMQ.addEventListener("change", placeAddForm);
  loadData();
  save();
  $("#sortMode").value = sortMode;
  $("#year").textContent = new Date().getFullYear();
  updateClock();
  setInterval(updateClock, 30000);
  // Segarkan countdown tiap menit (tidak saat sheet terbuka)
  setInterval(() => {
    if ($("#page-app").classList.contains("active") && !dlgEdit.open && !dlgAdd.open) render();
  }, 60000);
  showPage(location.hash.replace("#", "") || "app");
})();
