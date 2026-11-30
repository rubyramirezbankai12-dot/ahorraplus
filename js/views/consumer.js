import { session } from "../auth.js";
import { where } from "../firebase.js";
import { getAll, getActivePromos } from "../db.js";
import { $, $$, esc, fmtDate, kpi, badge, barChart, panelLayout, toast, emptyState } from "../ui.js";
import { promoCard } from "./public.js";

const MENU = [
  { id: "resumen", icon: "📊", label: "Mi resumen" },
  { id: "codigos", icon: "🎟️", label: "Mis códigos" }
];

export async function render(section, app) {
  const sec = MENU.some(m => m.id === section) ? section : "resumen";
  app.innerHTML = panelLayout("Panel del consumidor", MENU, sec, '<div id="content"><div class="loader">Cargando…</div></div>');
  const canjes = await getAll("canjes", where("usuarioId", "==", session.user.uid));
  canjes.sort((a, b) => (b.fechaGeneracion?.seconds || 0) - (a.fechaGeneracion?.seconds || 0));
  if (sec === "codigos") return codigos($("#content"), canjes);
  return resumen($("#content"), canjes);
}

async function resumen(root, canjes) {
  const usados = canjes.filter(c => c.estado === "utilizado").length;
  const pend = canjes.filter(c => c.estado === "generado").length;
  const negocios = new Set(canjes.map(c => c.establecimientoId)).size;
  const porCat = {};
  canjes.forEach(c => { porCat[c.categoria || "Otros"] = (porCat[c.categoria || "Otros"] || 0) + 1; });
  const catItems = Object.entries(porCat).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  const cats = new Set(Object.keys(porCat)), yaTengo = new Set(canjes.map(c => c.promocionId));
  let sugeridas = [];
  try {
    const todas = await getActivePromos();
    sugeridas = todas.filter(p => !yaTengo.has(p.id) && (cats.size === 0 || cats.has(p.categoria))).slice(0, 3);
  } catch (e) { console.warn(e); }
  root.innerHTML = `<h1>Hola, ${esc(session.profile.nombre)} 👋</h1>
    <div class="grid g4">${kpi("Códigos obtenidos", canjes.length, "🎟️")}${kpi("Pendientes por usar", pend, "⏳")}${kpi("Beneficios canjeados", usados, "✅")}${kpi("Negocios distintos", negocios, "🏪")}</div>
    <div class="grid g2" style="margin-top:1rem">
      <div class="card"><h3>Tus códigos por categoría</h3>${barChart(catItems)}</div>
      <div class="card"><h3>Últimos códigos</h3>${canjes.length ? `<div class="table-wrap"><table><tr><th>Código</th><th>Promoción</th><th>Estado</th></tr>${canjes.slice(0, 5).map(c => `<tr><td><strong>${esc(c.codigo)}</strong></td><td>${esc(c.promocionTitulo)}</td><td>${badge(c.estado)}</td></tr>`).join("")}</table></div>` : '<p class="muted">Aún no tienes códigos. <a href="#/explorar">Explora promociones</a>.</p>'}</div></div>
    <div class="section-title"><h2>Promociones para ti</h2><a href="#/explorar">Explorar más</a></div>
    ${sugeridas.length ? `<div class="grid g3">${sugeridas.map(promoCard).join("")}</div>` : emptyState("No hay sugerencias por ahora.")}`;
}

function codigos(root, canjes) {
  const draw = f => {
    const r = canjes.filter(c => !f || c.estado === f);
    $("#tbl").innerHTML = r.length ? `<table><tr><th>Código</th><th>Promoción</th><th>Negocio</th><th>Generado</th><th>Utilizado</th><th>Estado</th><th></th></tr>${r.map(c => `<tr>
      <td><strong>${esc(c.codigo)}</strong></td><td>${esc(c.promocionTitulo)}</td><td>${esc(c.establecimientoNombre)}</td>
      <td>${fmtDate(c.fechaGeneracion)}</td><td>${fmtDate(c.fechaUso)}</td><td>${badge(c.estado)}</td>
      <td><button class="btn small ghost" data-copy="${esc(c.codigo)}">Copiar</button></td></tr>`).join("")}</table>` : emptyState("No hay códigos para mostrar.");
    $$("[data-copy]").forEach(b => b.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(b.dataset.copy); toast("Código copiado"); } catch { toast("No se pudo copiar", "err"); }
    }));
  };
  root.innerHTML = `<div class="row-between"><h1>Mis códigos</h1><select id="fs" style="width:auto"><option value="">Todos</option><option value="generado">Pendientes</option><option value="utilizado">Utilizados</option></select></div>
    <div class="card table-wrap" id="tbl"></div>`;
  $("#fs").addEventListener("change", e => draw(e.target.value));
  draw("");
}
