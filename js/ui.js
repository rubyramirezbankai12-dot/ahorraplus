export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const money = n => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n || 0);
export const toDate = v => (!v ? null : v.toDate ? v.toDate() : new Date(v));
export const fmtDate = v => {
  const d = toDate(v);
  return d ? d.toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" }) : "—";
};
export const dateInput = v => {
  const d = toDate(v);
  if (!d) return "";
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export function toast(msg, type = "ok") {
  const t = document.createElement("div");
  t.className = "toast " + type;
  t.textContent = msg;
  $("#toasts").append(t);
  setTimeout(() => t.remove(), 4500);
}

export function openModal(html) {
  closeModal();
  const b = document.createElement("div");
  b.className = "modal-backdrop";
  b.innerHTML = `<div class="modal" role="dialog">${html}</div>`;
  b.addEventListener("mousedown", e => { if (e.target === b) closeModal(); });
  $("#modalRoot").append(b);
  return b.firstElementChild;
}
export const closeModal = () => { $("#modalRoot").innerHTML = ""; };

const BADGE = {
  activa: "ok", activo: "ok", utilizado: "ok", pendiente: "warn", generado: "info",
  rechazada: "bad", desactivada: "bad", inactivo: "bad", vencida: "muted", vencido: "muted"
};
export const badge = estado => `<span class="badge ${BADGE[estado] || "muted"}">${esc(estado)}</span>`;

// El 3er parámetro (antes un emoji) se ignora; "accent" resalta el indicador principal
export const kpi = (label, value, icon = "", hint = "", accent = false) =>
  `<div class="card kpi${accent ? " accent" : ""}"><div class="lbl">${esc(label)}</div><div class="val">${value}</div>${hint ? `<div class="hint">${esc(hint)}</div>` : ""}</div>`;

export const emptyState = msg => `<div class="empty">${esc(msg)}</div>`;

const P = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONS = {
  resumen: P('<path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z"/>'),
  promociones: P('<path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="8.5" r="1.2"/>'),
  codigos: P('<path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4V6z"/><path d="M14 6v12" stroke-dasharray="2 2.5"/>'),
  negocio: P('<path d="M4 9l1-5h14l1 5M4 9v11h16V9M4 9a3 3 0 0 0 5.3 1.9A3 3 0 0 0 14.7 10.9 3 3 0 0 0 20 9M10 20v-5h4v5"/>'),
  plan: P('<path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5"/>'),
  usuarios: P('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-3.5 3-5.5 6.5-5.5s6 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .7 3.2 2.5 3.5 5.2"/>'),
  reportes: P('<path d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3"/>')
};
ICONS.canjes = ICONS.codigos;
ICONS.establecimientos = ICONS.negocio;
ICONS.planes = ICONS.plan;

export function barChart(items, fmt = v => v) {
  if (!items.length) return '<p class="muted">Sin datos todavía.</p>';
  const max = Math.max(1, ...items.map(i => i.value));
  return `<div class="bars">${items.map(i => `<div class="bar-row"><span class="bar-label" title="${esc(i.label)}">${esc(i.label)}</span><div class="bar-track"><div class="bar-fill" style="width:${(i.value / max * 100).toFixed(1)}%"></div></div><span class="bar-val">${fmt(i.value)}</span></div>`).join("")}</div>`;
}

export function panelLayout(title, items, active, content) {
  return `<div class="panel"><aside class="sidebar"><h3>${esc(title)}</h3>${items.map(i =>
    `<a class="${i.id === active ? "active" : ""}" href="#/panel/${i.id}">${ICONS[i.id] || ""}${esc(i.label)}</a>`).join("")}</aside><section class="panel-main">${content}</section></div>`;
}

export function setBusy(btn, busy) {
  if (!btn) return;
  btn.disabled = busy;
  if (busy) { btn.dataset.t = btn.textContent; btn.textContent = "Procesando…"; }
  else if (btn.dataset.t) btn.textContent = btn.dataset.t;
}

export function errMsg(e) {
  const m = {
    "auth/invalid-credential": "Correo o contraseña incorrectos.",
    "auth/wrong-password": "Correo o contraseña incorrectos.",
    "auth/user-not-found": "Correo o contraseña incorrectos.",
    "auth/email-already-in-use": "Ese correo ya está registrado.",
    "auth/weak-password": "La contraseña debe tener al menos 6 caracteres.",
    "auth/invalid-email": "El correo no es válido.",
    "auth/too-many-requests": "Demasiados intentos. Intenta más tarde.",
    "permission-denied": "No tienes permiso para realizar esta acción."
  };
  const code = e?.code || "";
  return m[code] || m[code.replace("firestore/", "")] || e?.message || "Ocurrió un error inesperado.";
}