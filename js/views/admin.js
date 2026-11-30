import { session } from "../auth.js";
import { db, doc, addDoc, updateDoc, deleteDoc, collection, where, serverTimestamp } from "../firebase.js";
import { getAll, descuentoLabel, estadoEfectivo, effectivePlan, PLANES_EJEMPLO } from "../db.js";
import { $, $$, esc, fmtDate, toDate, money, toast, kpi, badge, barChart, panelLayout, errMsg, openModal, closeModal, setBusy, emptyState } from "../ui.js";
import { openPromoForm } from "./promoForm.js";

const MENU = [
  { id: "resumen", icon: "📊", label: "Dashboard" },
  { id: "usuarios", icon: "👥", label: "Usuarios" },
  { id: "establecimientos", icon: "🏪", label: "Establecimientos" },
  { id: "promociones", icon: "🏷️", label: "Promociones" },
  { id: "planes", icon: "⭐", label: "Planes comerciales" },
  { id: "reportes", icon: "📈", label: "Reportes" }
];
const SECCIONES = { resumen, usuarios, establecimientos, promociones, planes, reportes };
const ROL = { admin: "Administrador", establecimiento: "Establecimiento", consumidor: "Consumidor" };

export async function render(section, app) {
  const sec = SECCIONES[section] ? section : "resumen";
  app.innerHTML = panelLayout("Administración", MENU, sec, '<div id="content"><div class="loader">Cargando…</div></div>');
  await SECCIONES[sec]($("#content"));
}

const mesKey = v => { const d = toDate(v); return d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` : "—"; };
const contar = (arr, fn) => arr.reduce((m, x) => { const k = fn(x); m[k] = (m[k] || 0) + 1; return m; }, {});
const aItems = (obj, n = 8) => Object.entries(obj).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, n);

async function resumen(root) {
  const [usuarios, ests, promos, canjes, vistas, subs] = await Promise.all(
    ["usuarios", "establecimientos", "promociones", "canjes", "visualizaciones", "suscripciones"].map(c => getAll(c)));
  const consumidores = usuarios.filter(u => u.rol === "consumidor").length;
  const activos = ests.filter(e => e.estado === "activo").length;
  const activas = promos.filter(p => estadoEfectivo(p) === "activa").length;
  const pend = promos.filter(p => p.estado === "pendiente").length;
  const usados = canjes.filter(c => c.estado === "utilizado").length;
  const ingresos = subs.reduce((s, x) => s + (x.precio || 0), 0);
  const destIngresos = subs.filter(s => s.planDestacadas).reduce((s, x) => s + (x.precio || 0), 0);
  const popular = promos.map(p => ({
    p, v: vistas.filter(x => x.promocionId === p.id).length,
    c: canjes.filter(x => x.promocionId === p.id && x.estado === "utilizado").length
  })).sort((a, b) => (b.c * 3 + b.v) - (a.c * 3 + a.v)).slice(0, 5);
  root.innerHTML = `<h1>Dashboard administrativo</h1>
    ${pend ? `<div class="notice">Hay ${pend} promoción(es) pendiente(s) de aprobación. <a href="#/panel/promociones">Revisar ahora</a></div>` : ""}
    <div class="grid g3">
      ${kpi("Usuarios registrados (consumidores)", consumidores, "👥", `${usuarios.length} cuentas en total`)}
      ${kpi("Establecimientos afiliados", activos, "🏪", `${ests.length} registrados`)}
      ${kpi("Promociones activas", activas, "🏷️", `${promos.length} en total`)}
      ${kpi("Promociones canjeadas", usados, "✅", `${canjes.length} códigos generados`)}
      ${kpi("Ingresos de la plataforma", money(ingresos), "💰", `Planes premium: ${money(destIngresos)}`)}
      ${kpi("Visualizaciones totales", vistas.length, "👁️")}
    </div>
    <div class="card" style="margin-top:1rem"><h3>Promociones más populares</h3>${popular.length ? `<div class="table-wrap"><table>
      <tr><th>Promoción</th><th>Negocio</th><th>Visualizaciones</th><th>Canjes</th></tr>
      ${popular.map(r => `<tr><td>${esc(r.p.titulo)}</td><td>${esc(r.p.establecimientoNombre)}</td><td>${r.v}</td><td>${r.c}</td></tr>`).join("")}</table></div>` : '<p class="muted">Sin datos todavía.</p>'}</div>`;
}

async function usuarios(root) {
  const lista = await getAll("usuarios");
  lista.sort((a, b) => (b.fechaRegistro?.seconds || 0) - (a.fechaRegistro?.seconds || 0));
  root.innerHTML = `<h1>Usuarios</h1><div class="card table-wrap"><table><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Registro</th><th>Estado</th><th></th></tr>
    ${lista.map(u => `<tr><td>${esc(u.nombre)}</td><td>${esc(u.email)}</td><td>${esc(ROL[u.rol] || u.rol)}</td><td>${fmtDate(u.fechaRegistro)}</td>
    <td>${badge(u.activo === false ? "inactivo" : "activo")}</td>
    <td>${u.id === session.user.uid ? "" : `<button class="btn small ${u.activo === false ? "" : "danger"}" data-t="${u.id}" data-a="${u.activo === false}">${u.activo === false ? "Activar" : "Desactivar"}</button>`}</td></tr>`).join("")}</table></div>`;
  $$("[data-t]").forEach(b => b.addEventListener("click", async () => {
    try { await updateDoc(doc(db, "usuarios", b.dataset.t), { activo: b.dataset.a === "true" }); toast("Usuario actualizado."); usuarios(root); }
    catch (e) { toast(errMsg(e), "err"); }
  }));
}

async function establecimientos(root) {
  const lista = await getAll("establecimientos");
  root.innerHTML = `<h1>Establecimientos</h1><div class="card table-wrap"><table><tr><th>Negocio</th><th>Categoría</th><th>Ubicación</th><th>Contacto</th><th>Plan</th><th>Estado</th><th></th></tr>
    ${lista.map(e => `<tr><td>${esc(e.nombreComercial)}</td><td>${esc(e.categoria)}</td><td>${esc(e.ubicacion || "—")}</td><td>${esc(e.contactoEmail || "")}<div class="small muted">${esc(e.telefono || "")}</div></td>
    <td>${esc(effectivePlan(e).nombre)}</td><td>${badge(e.estado)}</td>
    <td><button class="btn small ${e.estado === "activo" ? "danger" : ""}" data-e="${e.id}" data-s="${e.estado}">${e.estado === "activo" ? "Desactivar" : "Activar"}</button></td></tr>`).join("")}</table></div>`;
  $$("[data-e]").forEach(b => b.addEventListener("click", async () => {
    const nuevo = b.dataset.s === "activo" ? "inactivo" : "activo";
    try {
      await updateDoc(doc(db, "establecimientos", b.dataset.e), { estado: nuevo });
      if (nuevo === "inactivo") {
        const ps = await getAll("promociones", where("establecimientoId", "==", b.dataset.e));
        await Promise.all(ps.filter(p => p.estado === "activa").map(p => updateDoc(doc(db, "promociones", p.id), { estado: "desactivada" })));
      }
      toast("Establecimiento actualizado."); establecimientos(root);
    } catch (e) { toast(errMsg(e), "err"); }
  }));
}

async function promociones(root, filtro = "") {
  const [promos, ests] = await Promise.all([getAll("promociones"), getAll("establecimientos")]);
  const mapa = Object.fromEntries(ests.map(e => [e.id, e]));
  promos.sort((a, b) => (toDate(b.creadoEn) || 0) - (toDate(a.creadoEn) || 0));
  const lista = promos.filter(p => !filtro || estadoEfectivo(p) === filtro);
  const reload = () => promociones(root, filtro);
  const accion = p => {
    const e = p.estado;
    const b = (a, t, c = "") => `<button class="btn small ${c}" data-a="${a}" data-id="${p.id}">${t}</button>`;
    return (e === "pendiente" ? b("aprobar", "Aprobar") + b("rechazar", "Rechazar", "danger") : "") +
      (e === "activa" ? b("desactivar", "Desactivar", "danger") : "") +
      (e === "desactivada" || e === "rechazada" ? b("aprobar", "Reactivar") : "") +
      b("editar", "Editar", "ghost") + b("eliminar", "Eliminar", "danger");
  };
  root.innerHTML = `<div class="row-between"><h1>Promociones</h1><select id="fs" style="width:auto">
    ${["", "pendiente", "activa", "vencida", "rechazada", "desactivada"].map(s => `<option value="${s}" ${s === filtro ? "selected" : ""}>${s ? s[0].toUpperCase() + s.slice(1) + "s" : "Todas"}</option>`).join("")}</select></div>
    <div class="card table-wrap">${lista.length ? `<table><tr><th>Promoción</th><th>Negocio</th><th>Descuento</th><th>Vigencia</th><th>Estado</th><th></th></tr>
    ${lista.map(p => `<tr><td>${esc(p.titulo)}</td><td>${esc(p.establecimientoNombre)}</td><td>${esc(descuentoLabel(p))}</td><td>${fmtDate(p.fechaInicio)} – ${fmtDate(p.fechaVencimiento)}</td><td>${badge(estadoEfectivo(p))}${p.destacada ? " ★" : ""}</td><td>${accion(p)}</td></tr>`).join("")}</table>` : emptyState("No hay promociones con este filtro.")}</div>`;
  $("#fs").addEventListener("change", e => promociones(root, e.target.value));
  $$("[data-a]").forEach(b => b.addEventListener("click", async () => {
    const p = promos.find(x => x.id === b.dataset.id), ref = doc(db, "promociones", p.id);
    try {
      switch (b.dataset.a) {
        case "aprobar": {
          const dest = mapa[p.establecimientoId] ? effectivePlan(mapa[p.establecimientoId]).destacadas : false;
          await updateDoc(ref, { estado: "activa", destacada: dest, aprobadaEn: serverTimestamp(), motivoRechazo: "" }); break;
        }
        case "rechazar": {
          const motivo = prompt("Motivo del rechazo (opcional):");
          if (motivo === null) return;
          await updateDoc(ref, { estado: "rechazada", destacada: false, motivoRechazo: motivo }); break;
        }
        case "desactivar": await updateDoc(ref, { estado: "desactivada", destacada: false }); break;
        case "eliminar": if (!confirm("¿Eliminar definitivamente esta promoción?")) return; await deleteDoc(ref); break;
        case "editar": return openPromoForm({ promo: p, admin: true, onSaved: reload });
      }
      toast("Promoción actualizada."); reload();
    } catch (e) { toast(errMsg(e), "err"); }
  }));
}

async function planes(root) {
  const lista = (await getAll("planes")).sort((a, b) => a.precio - b.precio);
  const reload = () => planes(root);
  root.innerHTML = `<div class="row-between"><h1>Planes comerciales</h1><div>
    ${lista.length ? "" : '<button class="btn ghost" id="seed">Cargar planes de ejemplo</button> '}<button class="btn" id="nuevo">+ Nuevo plan</button></div></div>
    <div class="card table-wrap">${lista.length ? `<table><tr><th>Plan</th><th>Precio</th><th>Duración</th><th>Promociones</th><th>Destacadas</th><th>Estado</th><th></th></tr>
    ${lista.map(p => `<tr><td>${esc(p.nombre)}<div class="small muted">${esc(p.descripcion || "")}</div></td><td>${money(p.precio)}</td><td>${p.duracionDias} días</td><td>${p.maxPromociones}</td><td>${p.destacadas ? "Sí ★" : "No"}</td><td>${badge(p.activo === false ? "inactivo" : "activo")}</td>
    <td><button class="btn small ghost" data-e="${p.id}">Editar</button><button class="btn small danger" data-d="${p.id}">Eliminar</button></td></tr>`).join("")}</table>` : emptyState("Aún no hay planes. Crea uno o carga los de ejemplo.")}</div>`;
  const form = plan => {
    const p = plan || { activo: true, duracionDias: 30, maxPromociones: 10, precio: 0 };
    const m = openModal(`<h2>${plan ? "Editar" : "Nuevo"} plan</h2><form id="pf">
      <label>Nombre</label><input name="nombre" required value="${esc(p.nombre)}">
      <label>Descripción</label><input name="descripcion" value="${esc(p.descripcion)}">
      <div class="form-row"><div><label>Precio (MXN)</label><input name="precio" type="number" min="0" step="any" required value="${esc(p.precio)}"></div>
      <div><label>Duración (días)</label><input name="duracionDias" type="number" min="1" required value="${esc(p.duracionDias)}"></div></div>
      <label>Máximo de promociones</label><input name="maxPromociones" type="number" min="1" required value="${esc(p.maxPromociones)}">
      <label class="check"><input type="checkbox" name="destacadas" ${p.destacadas ? "checked" : ""}> Incluye promociones destacadas</label>
      <label class="check"><input type="checkbox" name="activo" ${p.activo !== false ? "checked" : ""}> Plan disponible para contratar</label>
      <div class="row-between" style="margin-top:1rem"><button type="button" class="btn ghost" id="cx">Cancelar</button><button class="btn">Guardar</button></div></form>`);
    $("#cx", m).addEventListener("click", closeModal);
    $("#pf", m).addEventListener("submit", async e => {
      e.preventDefault();
      const f = e.target, btn = $("button.btn:not(.ghost)", f);
      const data = { nombre: f.nombre.value.trim(), descripcion: f.descripcion.value.trim(), precio: Number(f.precio.value), duracionDias: Number(f.duracionDias.value), maxPromociones: Number(f.maxPromociones.value), destacadas: f.destacadas.checked, activo: f.activo.checked };
      setBusy(btn, true);
      try {
        if (plan) await updateDoc(doc(db, "planes", plan.id), data); else await addDoc(collection(db, "planes"), data);
        closeModal(); toast("Plan guardado."); reload();
      } catch (err) { setBusy(btn, false); toast(errMsg(err), "err"); }
    });
  };
  $("#nuevo").addEventListener("click", () => form(null));
  const seed = $("#seed");
  if (seed) seed.addEventListener("click", async () => {
    try { await Promise.all(PLANES_EJEMPLO.map(p => addDoc(collection(db, "planes"), p))); toast("Planes de ejemplo cargados."); reload(); }
    catch (e) { toast(errMsg(e), "err"); }
  });
  $$("[data-e]").forEach(b => b.addEventListener("click", () => form(lista.find(p => p.id === b.dataset.e))));
  $$("[data-d]").forEach(b => b.addEventListener("click", async () => {
    if (!confirm("¿Eliminar este plan? Las suscripciones existentes no se modifican.")) return;
    try { await deleteDoc(doc(db, "planes", b.dataset.d)); reload(); } catch (e) { toast(errMsg(e), "err"); }
  }));
}

async function reportes(root) {
  const [subs, canjes, vistas] = await Promise.all(["suscripciones", "canjes", "visualizaciones"].map(c => getAll(c)));
  const porMes = {}, porPlan = {};
  subs.forEach(s => { porMes[mesKey(s.fechaInicio)] = (porMes[mesKey(s.fechaInicio)] || 0) + s.precio; porPlan[s.planNombre] = (porPlan[s.planNombre] || 0) + s.precio; });
  const meses = Object.entries(porMes).map(([label, value]) => ({ label, value })).sort((a, b) => a.label.localeCompare(b.label));
  const usados = canjes.filter(c => c.estado === "utilizado");
  root.innerHTML = `<h1>Reportes</h1><div class="grid g2">
    <div class="card"><h3>Ingresos por mes</h3>${barChart(meses, money)}</div>
    <div class="card"><h3>Ingresos por plan</h3>${barChart(aItems(porPlan), money)}</div>
    <div class="card"><h3>Canjes por categoría</h3>${barChart(aItems(contar(usados, c => c.categoria || "Otros")))}</div>
    <div class="card"><h3>Canjes por establecimiento</h3>${barChart(aItems(contar(usados, c => c.establecimientoNombre || "—")))}</div>
    <div class="card"><h3>Visualizaciones vs. canjes</h3>${barChart([{ label: "Visualizaciones", value: vistas.length }, { label: "Códigos generados", value: canjes.length }, { label: "Canjes", value: usados.length }])}</div></div>
    <div class="card table-wrap" style="margin-top:1rem"><h3>Suscripciones</h3>${subs.length ? `<table><tr><th>Negocio</th><th>Plan</th><th>Precio</th><th>Inicio</th><th>Vigencia</th></tr>
    ${subs.sort((a, b) => (b.creadaEn?.seconds || 0) - (a.creadaEn?.seconds || 0)).map(s => `<tr><td>${esc(s.establecimientoNombre)}</td><td>${esc(s.planNombre)}</td><td>${money(s.precio)}</td><td>${fmtDate(s.fechaInicio)}</td><td>${fmtDate(s.fechaVigencia)}</td></tr>`).join("")}</table>` : '<p class="muted">Sin suscripciones.</p>'}</div>`;
}
