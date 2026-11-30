import { session, refreshSession } from "../auth.js";
import { db, doc, getDoc, addDoc, updateDoc, deleteDoc, collection, where, serverTimestamp, Timestamp } from "../firebase.js";
import { getAll, vigente, descuentoLabel, estadoEfectivo, effectivePlan, genCode, CATEGORIAS, PLAN_GRATIS, planesDisponibles } from "../db.js";
import { $, $$, esc, fmtDate, toDate, money, toast, kpi, badge, barChart, panelLayout, errMsg, setBusy, emptyState } from "../ui.js";
import { openPromoForm } from "./promoForm.js";

const MENU = [
  { id: "resumen", icon: "📊", label: "Resumen" },
  { id: "promociones", icon: "🏷️", label: "Mis promociones" },
  { id: "canjes", icon: "🎟️", label: "Códigos de canje" },
  { id: "negocio", icon: "🏪", label: "Mi negocio" },
  { id: "plan", icon: "⭐", label: "Mi plan" }
];
const SECCIONES = { resumen, promociones, canjes, negocio, plan };

export async function render(section, app) {
  const est = session.est;
  if (!est) { app.innerHTML = emptyState("No se encontró la información de tu negocio."); return; }
  const sec = SECCIONES[section] ? section : "resumen";
  app.innerHTML = panelLayout(est.nombreComercial, MENU, sec, '<div id="content"><div class="loader">Cargando…</div></div>');
  await SECCIONES[sec]($("#content"), est, session.user.uid);
}

async function resumen(root, est, uid) {
  const [promos, vistas, canjes] = await Promise.all([
    getAll("promociones", where("establecimientoId", "==", uid)),
    getAll("visualizaciones", where("establecimientoId", "==", uid)),
    getAll("canjes", where("establecimientoId", "==", uid))
  ]);
  const activas = promos.filter(p => estadoEfectivo(p) === "activa").length;
  const pend = promos.filter(p => p.estado === "pendiente").length;
  const usados = canjes.filter(c => c.estado === "utilizado").length;
  const conv = vistas.length ? (usados / vistas.length) * 100 : 0;
  const plan = effectivePlan(est);
  const dias = [...Array(7)].map((_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - i)); return d; });
  const porDia = dias.map(d => ({
    label: d.toLocaleDateString("es-MX", { weekday: "short", day: "numeric" }),
    value: vistas.filter(v => { const t = toDate(v.fecha); return t && t.toDateString() === d.toDateString(); }).length
  }));
  const filas = promos.map(p => ({
    p, v: vistas.filter(x => x.promocionId === p.id).length,
    g: canjes.filter(c => c.promocionId === p.id).length,
    u: canjes.filter(c => c.promocionId === p.id && c.estado === "utilizado").length
  })).sort((a, b) => (b.v + b.g) - (a.v + a.g));
  root.innerHTML = `<h1>Resumen de ${esc(est.nombreComercial)}</h1>
    ${pend ? `<div class="notice">Tienes ${pend} promoción(es) pendiente(s) de aprobación por el administrador.</div>` : ""}
    <div class="grid g4">${kpi("Promociones activas", activas, "🏷️", `Plan ${plan.nombre}`)}${kpi("Visualizaciones", vistas.length, "👁️")}${kpi("Códigos generados", canjes.length, "🎟️")}${kpi("Códigos canjeados", usados, "✅", `Conversión ${conv.toFixed(1)}%`)}</div>
    <div class="grid g2" style="margin-top:1rem">
      <div class="card"><h3>Visualizaciones (últimos 7 días)</h3>${barChart(porDia)}</div>
      <div class="card"><h3>Más populares</h3>${barChart(filas.slice(0, 5).map(r => ({ label: r.p.titulo, value: r.v + r.g })))}</div></div>
    <div class="card" style="margin-top:1rem"><h3>Desempeño por promoción</h3>${filas.length ? `<div class="table-wrap"><table>
      <tr><th>Promoción</th><th>Estado</th><th>Vistas</th><th>Códigos</th><th>Canjeados</th><th>Conversión</th></tr>
      ${filas.map(r => `<tr><td>${esc(r.p.titulo)}</td><td>${badge(estadoEfectivo(r.p))}</td><td>${r.v}</td><td>${r.g}</td><td>${r.u}</td><td>${r.v ? ((r.u / r.v) * 100).toFixed(1) : "0.0"}%</td></tr>`).join("")}</table></div>` : '<p class="muted">Publica tu primera promoción para ver estadísticas.</p>'}</div>`;
}

async function promociones(root, est, uid) {
  const promos = await getAll("promociones", where("establecimientoId", "==", uid));
  promos.sort((a, b) => (toDate(b.creadoEn) || 0) - (toDate(a.creadoEn) || 0));
  const ocupadas = promos.filter(p => p.estado === "pendiente" || p.estado === "activa").length;
  const plan = effectivePlan(est);
  const reload = () => promociones(root, est, uid);
  root.innerHTML = `<div class="row-between"><h1>Mis promociones</h1><button class="btn" id="nueva">+ Nueva promoción</button></div>
    <p class="muted small">Plan ${esc(plan.nombre)}: ${ocupadas} de ${plan.maxPromociones} promociones activas o pendientes.</p>
    <div class="card table-wrap">${promos.length ? `<table><tr><th>Promoción</th><th>Descuento</th><th>Vigencia</th><th>Estado</th><th></th></tr>
      ${promos.map(p => `<tr><td>${esc(p.titulo)}${p.estado === "rechazada" && p.motivoRechazo ? `<div class="small muted">Motivo: ${esc(p.motivoRechazo)}</div>` : ""}</td><td>${esc(descuentoLabel(p))}</td>
      <td>${fmtDate(p.fechaInicio)} – ${fmtDate(p.fechaVencimiento)}</td><td>${badge(estadoEfectivo(p))}${p.destacada ? " ★" : ""}</td>
      <td><button class="btn small ghost" data-edit="${p.id}">Editar</button><button class="btn small danger" data-del="${p.id}">Eliminar</button></td></tr>`).join("")}</table>` : emptyState("Aún no has publicado promociones.")}</div>`;
  $("#nueva").addEventListener("click", () => openPromoForm({ est, count: ocupadas, onSaved: reload }));
  $$("[data-edit]").forEach(b => b.addEventListener("click", () => openPromoForm({ promo: promos.find(p => p.id === b.dataset.edit), est, onSaved: reload })));
  $$("[data-del]").forEach(b => b.addEventListener("click", async () => {
    if (!confirm("¿Eliminar esta promoción?")) return;
    try { await deleteDoc(doc(db, "promociones", b.dataset.del)); toast("Promoción eliminada."); reload(); }
    catch (e) { toast(errMsg(e), "err"); }
  }));
}

async function canjes(root, est, uid) {
  const [lista, promos] = await Promise.all([
    getAll("canjes", where("establecimientoId", "==", uid)),
    getAll("promociones", where("establecimientoId", "==", uid))
  ]);
  lista.sort((a, b) => (b.fechaGeneracion?.seconds || 0) - (a.fechaGeneracion?.seconds || 0));
  const activas = promos.filter(p => estadoEfectivo(p) === "activa");
  const reload = () => canjes(root, est, uid);
  root.innerHTML = `<h1>Códigos de canje</h1>
    <div class="grid g2">
      <div class="card"><h3>Validar código de cliente</h3><form id="fv"><label>Código</label><input name="codigo" placeholder="AHP-XXXXXX" required style="text-transform:uppercase"><p><button class="btn">Validar y canjear</button></p></form><div id="resV"></div></div>
      <div class="card"><h3>Generar código en mostrador</h3>${activas.length ? `<form id="fg"><label>Promoción</label><select name="promo">${activas.map(p => `<option value="${p.id}">${esc(p.titulo)}</option>`).join("")}</select><p><button class="btn">Generar código</button></p></form>` : '<p class="muted">Necesitas al menos una promoción activa.</p>'}<div id="resG"></div></div></div>
    <div class="card table-wrap" style="margin-top:1rem"><h3>Historial</h3>${lista.length ? `<table><tr><th>Código</th><th>Promoción</th><th>Cliente</th><th>Generado</th><th>Utilizado</th><th>Estado</th></tr>
      ${lista.map(c => `<tr><td><strong>${esc(c.codigo)}</strong></td><td>${esc(c.promocionTitulo)}</td><td>${esc(c.usuarioNombre)}</td><td>${fmtDate(c.fechaGeneracion)}</td><td>${fmtDate(c.fechaUso)}</td><td>${badge(c.estado)}</td></tr>`).join("")}</table>` : '<p class="muted">Sin movimientos todavía.</p>'}</div>`;

  $("#fv").addEventListener("submit", async e => {
    e.preventDefault();
    const code = e.target.codigo.value.trim().toUpperCase(), out = $("#resV"), btn = $("button", e.target);
    setBusy(btn, true);
    try {
      const r = await getAll("canjes", where("codigo", "==", code), where("establecimientoId", "==", uid));
      if (!r.length) { out.innerHTML = '<p class="notice">Código no encontrado en tu negocio.</p>'; return; }
      const c = r[0];
      if (c.estado === "utilizado") { out.innerHTML = `<p class="notice">Este código ya fue utilizado el ${fmtDate(c.fechaUso)}.</p>`; return; }
      const ps = await getDoc(doc(db, "promociones", c.promocionId));
      if (!ps.exists() || ps.data().estado !== "activa" || !vigente(ps.data())) { out.innerHTML = '<p class="notice">La promoción ya no está vigente.</p>'; return; }
      await updateDoc(doc(db, "canjes", c.id), { estado: "utilizado", fechaUso: serverTimestamp() });
      toast("Código canjeado correctamente."); reload();
    } catch (err) { toast(errMsg(err), "err"); } finally { setBusy(btn, false); }
  });

  const fg = $("#fg");
  if (fg) fg.addEventListener("submit", async e => {
    e.preventDefault();
    const p = activas.find(x => x.id === e.target.promo.value), btn = $("button", e.target);
    setBusy(btn, true);
    try {
      const data = {
        codigo: genCode(), promocionId: p.id, promocionTitulo: p.titulo, usuarioId: null, usuarioNombre: "Cliente en mostrador",
        establecimientoId: uid, establecimientoNombre: est.nombreComercial, categoria: p.categoria,
        estado: "generado", fechaGeneracion: serverTimestamp(), fechaUso: null
      };
      await addDoc(collection(db, "canjes"), data);
      $("#resG").innerHTML = `<div class="code-box">${esc(data.codigo)}</div><p class="small muted">Entrega este código al cliente. Se validará aquí mismo.</p>`;
      setBusy(btn, false);
    } catch (err) { toast(errMsg(err), "err"); setBusy(btn, false); }
  });
}

async function negocio(root, est, uid) {
  root.innerHTML = `<h1>Mi negocio</h1><div class="card"><form id="f">
    <label>Nombre comercial</label><input name="nombreComercial" required value="${esc(est.nombreComercial)}">
    <label>Descripción</label><textarea name="descripcion" rows="3">${esc(est.descripcion)}</textarea>
    <div class="form-row"><div><label>Categoría</label><select name="categoria">${CATEGORIAS.map(c => `<option ${c === est.categoria ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
    <div><label>Ubicación</label><input name="ubicacion" value="${esc(est.ubicacion)}" placeholder="Ciudad, colonia o dirección"></div></div>
    <div class="form-row"><div><label>Teléfono</label><input name="telefono" value="${esc(est.telefono)}"></div>
    <div><label>Correo de contacto</label><input name="contactoEmail" type="email" value="${esc(est.contactoEmail)}"></div></div>
    <p><button class="btn">Guardar cambios</button></p></form></div>`;
  $("#f").addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target, btn = $("button", f);
    const data = {
      nombreComercial: f.nombreComercial.value.trim(), descripcion: f.descripcion.value.trim(), categoria: f.categoria.value,
      ubicacion: f.ubicacion.value.trim(), telefono: f.telefono.value.trim(), contactoEmail: f.contactoEmail.value.trim()
    };
    setBusy(btn, true);
    try {
      await updateDoc(doc(db, "establecimientos", uid), data);
      // Mantener los datos denormalizados de las promociones al día
      const promos = await getAll("promociones", where("establecimientoId", "==", uid));
      await Promise.all(promos.map(p => updateDoc(doc(db, "promociones", p.id), { establecimientoNombre: data.nombreComercial, categoria: data.categoria })));
      await refreshSession();
      toast("Información actualizada.");
    } catch (err) { toast(errMsg(err), "err"); }
    setBusy(btn, false);
  });
}

async function plan(root, est, uid) {
  const [lista, subs] = await Promise.all([planesDisponibles(), getAll("suscripciones", where("establecimientoId", "==", uid))]);
  subs.sort((a, b) => (b.creadaEn?.seconds || 0) - (a.creadaEn?.seconds || 0));
  const actual = effectivePlan(est);
  const todos = [PLAN_GRATIS, ...lista];
  root.innerHTML = `<h1>Mi plan</h1>
    <div class="card" style="margin-bottom:1rem"><strong>Plan actual: ${esc(actual.nombre)}</strong>
      <p class="muted">${actual.vence ? `Vigente hasta ${fmtDate(actual.vence)}.` : "Sin vencimiento."} Hasta ${actual.maxPromociones} promociones · ${actual.destacadas ? "con promociones destacadas ★" : "sin destacadas"}.</p></div>
    <div class="grid g3">${todos.map(p => `<div class="card plan-card ${p.id === actual.id ? "current" : ""}"><h3>${esc(p.nombre)}</h3>
      <div class="plan-price">${p.precio ? money(p.precio) : "Gratis"}</div><p class="muted">${esc(p.descripcion || "")}</p>
      <ul><li>${p.maxPromociones} promociones</li><li>${p.destacadas ? "Destacadas ★" : "Sin destacadas"}</li>${p.duracionDias ? `<li>${p.duracionDias} días de vigencia</li>` : ""}</ul>
      ${p.id === actual.id ? '<span class="badge ok">Plan actual</span>' : p.precio ? `<button class="btn" data-plan="${p.id}">Contratar</button>` : ""}</div>`).join("")}</div>
    <div class="card table-wrap" style="margin-top:1rem"><h3>Historial de suscripciones</h3>${subs.length ? `<table><tr><th>Plan</th><th>Precio</th><th>Inicio</th><th>Vigencia</th><th>Estado</th></tr>
      ${subs.map(s => `<tr><td>${esc(s.planNombre)}</td><td>${money(s.precio)}</td><td>${fmtDate(s.fechaInicio)}</td><td>${fmtDate(s.fechaVigencia)}</td><td>${badge(toDate(s.fechaVigencia) >= new Date() ? "activa" : "vencida")}</td></tr>`).join("")}</table>` : '<p class="muted">Aún no tienes suscripciones.</p>'}</div>`;
  $$("[data-plan]").forEach(b => b.addEventListener("click", async () => {
    const p = lista.find(x => x.id === b.dataset.plan);
    if (!confirm(`¿Contratar el plan ${p.nombre} por ${money(p.precio)}? (Pago simulado en esta versión)`)) return;
    setBusy(b, true);
    try {
      const ini = new Date(), fin = new Date();
      fin.setDate(fin.getDate() + (p.duracionDias || 30));
      await addDoc(collection(db, "suscripciones"), {
        establecimientoId: uid, establecimientoNombre: est.nombreComercial, planId: p.id, planNombre: p.nombre,
        precio: p.precio, planDestacadas: !!p.destacadas, fechaInicio: Timestamp.fromDate(ini), fechaVigencia: Timestamp.fromDate(fin), estado: "activa", creadaEn: serverTimestamp()
      });
      await updateDoc(doc(db, "establecimientos", uid), {
        planId: p.id, planNombre: p.nombre, planMaxPromos: p.maxPromociones, planDestacadas: !!p.destacadas, planVence: Timestamp.fromDate(fin)
      });
      await refreshSession();
      toast("¡Plan contratado!");
      plan(root, session.est, uid);
    } catch (e) { toast(errMsg(e), "err"); setBusy(b, false); }
  }));
}
