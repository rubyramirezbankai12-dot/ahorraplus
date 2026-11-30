import { session, login, register, resetPassword } from "../auth.js";
import { db, doc, getDoc, addDoc, collection, where, serverTimestamp } from "../firebase.js";
import { getAll, getActivePromos, vigente, descuentoLabel, descuentoParts, logView, genCode, CATEGORIAS, PLAN_GRATIS, planesDisponibles } from "../db.js";
import { $, $$, esc, fmtDate, toDate, money, toast, errMsg, setBusy, emptyState } from "../ui.js";

// Cupón: la cifra del descuento arriba, la línea punteada separa los datos del negocio
export function promoCard(p) {
  const d = descuentoParts(p);
  return `<a class="ticket ${p.destacada ? "is-featured" : ""}" href="#/promocion/${p.id}">
    <div class="t-top"><span class="t-cat">${esc(p.categoria)}</span>${p.destacada ? '<span class="t-flag">Destacada</span>' : ""}
      <span class="t-big">${esc(d.big)}</span><span class="t-small">${esc(d.small)}</span></div>
    <div class="t-body"><h3 class="t-title">${esc(p.titulo)}</h3><p class="t-biz">${esc(p.establecimientoNombre)}</p>
      <p class="t-date">Hasta el ${fmtDate(p.fechaVencimiento)}</p></div></a>`;
}

/* ---------- Página principal ---------- */
export async function home(app) {
  const promos = await getActivePromos();
  const dest = promos.filter(p => p.destacada);
  const rec = [...promos].sort((a, b) => (toDate(b.creadoEn) || 0) - (toDate(a.creadoEn) || 0)).slice(0, 8);
  app.innerHTML = `
    <section class="hero"><h1>Antes de pagar, busca tu descuento</h1>
      <p class="lead">Promociones de negocios locales con un código que canjeas directo en el establecimiento.</p>
      <form id="heroSearch" class="searchbar" role="search"><input name="q" placeholder="Busca una oferta o un negocio" aria-label="Buscar promociones"><button class="btn">Buscar</button></form>
      <div class="cats">${CATEGORIAS.map(c => `<a class="cat" href="#/explorar?cat=${encodeURIComponent(c)}">${esc(c)}</a>`).join("")}</div>
    </section>
    ${dest.length ? `<div class="section-title"><h2>Promociones destacadas</h2><a href="#/explorar">Ver todas</a></div>
      <div class="grid g3">${dest.slice(0, 6).map(promoCard).join("")}</div>` : ""}
    <div class="section-title"><h2>Ofertas recientes</h2>${rec.length ? '<a href="#/explorar">Ver todas</a>' : ""}</div>
    ${rec.length ? `<div class="grid g3">${rec.map(promoCard).join("")}</div>` : emptyState("Todavía no hay ofertas publicadas. Vuelve pronto.")}
    <section class="cta-band"><div><h2>¿Tienes un negocio?</h2><p>Publica tus promociones, genera códigos de canje y mide cuánta gente las usa.</p></div>
      <div class="actions"><a class="btn tag" href="#/registro?rol=establecimiento">Registrar mi negocio</a><a class="btn ghost" href="#/planes">Ver planes</a></div></section>`;
  $("#heroSearch").addEventListener("submit", e => {
    e.preventDefault();
    location.hash = "#/explorar?q=" + encodeURIComponent(new FormData(e.target).get("q"));
  });
}

/* ---------- Explorar ---------- */
export async function explorar(app, params) {
  const promos = await getActivePromos();
  const negocios = [...new Map(promos.map(p => [p.establecimientoId, p.establecimientoNombre])).entries()];
  const cat0 = params.get("cat") || "";
  app.innerHTML = `<h1>Explorar promociones</h1>
    <div class="filters">
      <input id="fq" placeholder="Buscar por nombre o descripción" value="${esc(params.get("q") || "")}" aria-label="Buscar">
      <select id="fc" aria-label="Categoría"><option value="">Todas las categorías</option>${CATEGORIAS.map(c => `<option ${c === cat0 ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
      <select id="fe" aria-label="Establecimiento"><option value="">Todos los establecimientos</option>${negocios.map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join("")}</select>
    </div><p id="count" class="muted small"></p><div id="list" class="grid g3"></div>`;
  const draw = () => {
    const q = $("#fq").value.trim().toLowerCase(), c = $("#fc").value, e = $("#fe").value;
    const r = promos.filter(p => (!c || p.categoria === c) && (!e || p.establecimientoId === e) &&
      (!q || `${p.titulo} ${p.descripcion} ${p.establecimientoNombre}`.toLowerCase().includes(q)));
    $("#count").textContent = r.length === 1 ? "1 promoción" : `${r.length} promociones`;
    $("#list").innerHTML = r.length ? r.map(promoCard).join("") : `<div style="grid-column:1/-1">${emptyState("No hay promociones con esos filtros. Prueba con otra categoría o borra la búsqueda.")}</div>`;
  };
  ["#fq", "#fc", "#fe"].forEach(s => $(s).addEventListener("input", draw));
  draw();
}

/* ---------- Detalle ---------- */
export async function detalle(app, id) {
  let p;
  try {
    const s = await getDoc(doc(db, "promociones", id));
    if (!s.exists()) throw new Error("no existe");
    p = { id: s.id, ...s.data() };
  } catch {
    app.innerHTML = emptyState("Esta promoción no existe o ya no está disponible.");
    return;
  }
  if (p.estado === "activa") logView(p);
  const esConsumidor = session.profile?.rol === "consumidor";
  let canje = null;
  if (esConsumidor) {
    const mios = await getAll("canjes", where("usuarioId", "==", session.user.uid));
    canje = mios.find(c => c.promocionId === p.id) || null;
  }
  const activa = p.estado === "activa" && vigente(p);
  const d = descuentoParts(p);
  const codeHtml = c => `<p class="muted small">Tu código de descuento</p><div class="code-box">${esc(c.codigo)}</div>
    <p class="small">Estado: <strong>${esc(c.estado)}</strong>. Muéstralo en el establecimiento al pagar.</p>`;
  app.innerHTML = `<a class="back" href="#/explorar">← Volver a explorar</a>
    <div class="grid g2"><div class="card">
      <div class="detail-head"><div class="detail-big ${p.destacada ? "is-featured" : ""}">${esc(d.big)}<small>${esc(d.small)}</small></div></div>
      <p class="muted" style="margin-top:1rem">${esc(p.categoria)}${p.destacada ? " · Destacada" : ""}</p>
      <h1>${esc(p.titulo)}</h1><p class="muted">${esc(p.establecimientoNombre)}</p><p>${esc(p.descripcion)}</p>
      <h3 style="margin-top:1.2rem">Condiciones</h3><p>${esc(p.condiciones || "Sin condiciones adicionales.")}</p>
      <p class="small muted">Válida del ${fmtDate(p.fechaInicio)} al ${fmtDate(p.fechaVencimiento)}</p></div>
    <div class="card" id="codeCard"><h2>Tu código</h2><div id="codeArea"></div></div></div>`;
  const area = $("#codeArea");
  if (!activa) area.innerHTML = '<p class="muted">Esta promoción no está disponible por ahora.</p>';
  else if (!session.user) area.innerHTML = '<p>Inicia sesión para obtener tu código de descuento.</p><a class="btn" href="#/login">Iniciar sesión</a> <a class="btn ghost" href="#/registro">Crear cuenta</a>';
  else if (!esConsumidor) area.innerHTML = '<p class="muted">Solo las cuentas de consumidor pueden obtener códigos.</p>';
  else if (canje) area.innerHTML = codeHtml(canje);
  else {
    area.innerHTML = '<p class="muted">Genera tu código y úsalo en el establecimiento.</p><button class="btn" id="getCode">Obtener código</button>';
    $("#getCode").addEventListener("click", async e => {
      setBusy(e.target, true);
      try {
        const data = {
          codigo: genCode(), promocionId: p.id, promocionTitulo: p.titulo, usuarioId: session.user.uid,
          usuarioNombre: session.profile.nombre, establecimientoId: p.establecimientoId,
          establecimientoNombre: p.establecimientoNombre, categoria: p.categoria,
          estado: "generado", fechaGeneracion: serverTimestamp(), fechaUso: null
        };
        await addDoc(collection(db, "canjes"), data);
        area.innerHTML = codeHtml(data);
        toast("Código generado");
      } catch (err) { setBusy(e.target, false); toast(errMsg(err), "err"); }
    });
  }
}

/* ---------- Planes comerciales ---------- */
export async function planes(app) {
  let lista = [];
  try { lista = await planesDisponibles(); } catch (e) { console.warn(e); }
  const todos = [PLAN_GRATIS, ...lista];
  const esNegocio = session.profile?.rol === "establecimiento";
  app.innerHTML = `<h1>Planes para negocios</h1><p class="muted" style="margin-bottom:1.2rem">Elige cuántas promociones publicar y si quieres aparecer como destacado.</p>
    <div class="grid g3">${todos.map(p => `<div class="card plan-card ${p.destacadas ? "featured" : ""}"><h3>${esc(p.nombre)}</h3>
      <div class="plan-price">${p.precio ? money(p.precio) : "Gratis"}</div>
      <p class="muted small">${p.duracionDias ? `Por ${p.duracionDias} días` : "Sin vencimiento"}</p>
      <p class="muted">${esc(p.descripcion || "")}</p>
      <ul><li>Hasta ${p.maxPromociones} promociones</li><li>${p.destacadas ? "Aparece en destacadas" : "Sin destacadas"}</li><li>Estadísticas de visitas y canjes</li></ul>
      ${esNegocio ? `<a class="btn ${p.destacadas ? "tag" : ""}" href="#/panel/plan">Gestionar mi plan</a>` : `<a class="btn ${p.destacadas ? "tag" : ""}" href="#/registro?rol=establecimiento">Empezar</a>`}</div>`).join("")}</div>`;
}

/* ---------- Login y registro ---------- */
export function loginView(app) {
  app.innerHTML = `<div class="card auth-box"><h2>Iniciar sesión</h2><p class="muted">Entra para ver tus códigos o administrar tu negocio.</p>
    <form id="f"><label>Correo electrónico</label><input name="email" type="email" required autocomplete="email">
    <label>Contraseña</label><input name="password" type="password" required autocomplete="current-password">
    <p style="margin-top:1.2rem"><button class="btn">Iniciar sesión</button></p></form>
    <p class="small"><a href="#" id="reset">Olvidé mi contraseña</a></p>
    <p class="small muted">¿No tienes cuenta? <a href="#/registro">Crear cuenta</a></p></div>`;
  $("#f").addEventListener("submit", async e => {
    e.preventDefault();
    const btn = $("button", e.target), f = new FormData(e.target);
    setBusy(btn, true);
    try { await login(f.get("email").trim(), f.get("password")); location.hash = "#/panel"; }
    catch (err) { toast(errMsg(err), "err"); setBusy(btn, false); }
  });
  $("#reset").addEventListener("click", async ev => {
    ev.preventDefault();
    const email = $("input[name=email]").value.trim();
    if (!email) return toast("Escribe tu correo y vuelve a pulsar el enlace.", "err");
    try { await resetPassword(email); toast("Te enviamos un correo para restablecer tu contraseña."); }
    catch (err) { toast(errMsg(err), "err"); }
  });
}

export function registerView(app, params) {
  const rol0 = params.get("rol") === "establecimiento" ? "establecimiento" : "consumidor";
  app.innerHTML = `<div class="card auth-box"><h2>Crear cuenta</h2><p class="muted">Es gratis y toma menos de un minuto.</p>
    <form id="f"><label>Tipo de cuenta</label>
    <select name="rol"><option value="consumidor" ${rol0 === "consumidor" ? "selected" : ""}>Consumidor: busco descuentos</option><option value="establecimiento" ${rol0 === "establecimiento" ? "selected" : ""}>Establecimiento: quiero publicar promociones</option></select>
    <label>Tu nombre</label><input name="nombre" required>
    <div id="neg"><label>Nombre del negocio</label><input name="negocio">
    <label>Categoría</label><select name="categoria">${CATEGORIAS.map(c => `<option>${esc(c)}</option>`).join("")}</select></div>
    <label>Correo electrónico</label><input name="email" type="email" required>
    <label>Contraseña (mínimo 6 caracteres)</label><input name="password" type="password" minlength="6" required>
    <p style="margin-top:1.2rem"><button class="btn">Crear cuenta</button></p></form>
    <p class="small muted">¿Ya tienes cuenta? <a href="#/login">Iniciar sesión</a></p></div>`;
  const sync = () => { $("#neg").style.display = $("select[name=rol]").value === "establecimiento" ? "" : "none"; };
  $("select[name=rol]").addEventListener("change", sync); sync();
  $("#f").addEventListener("submit", async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)), btn = $("button", e.target);
    if (f.rol === "establecimiento" && !f.negocio.trim()) return toast("Escribe el nombre de tu negocio.", "err");
    setBusy(btn, true);
    try {
      await register({ nombre: f.nombre.trim(), email: f.email.trim(), password: f.password, rol: f.rol, negocio: { nombre: f.negocio.trim(), categoria: f.categoria } });
      toast("Cuenta creada"); location.hash = "#/panel";
    } catch (err) { toast(errMsg(err), "err"); setBusy(btn, false); }
  });
}