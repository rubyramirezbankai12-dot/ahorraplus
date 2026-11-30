import { initAuth, session, logout, onSessionChange } from "./auth.js";
import { $, $$, esc, closeModal, emptyState } from "./ui.js";
import * as pub from "./views/public.js";
import * as consumer from "./views/consumer.js";
import * as business from "./views/business.js";
import * as admin from "./views/admin.js";

const ROL = { admin: "Administrador", establecimiento: "Establecimiento", consumidor: "Consumidor" };
const PANELES = { admin, establecimiento: business, consumidor: consumer };

function renderNav() {
  const p = session.profile, h = location.hash || "#/";
  const link = (href, txt) => `<a href="${href}" class="${h === href || (href !== "#/" && h.startsWith(href)) ? "active" : ""}">${txt}</a>`;
  let html = link("#/", "Inicio") + link("#/explorar", "Explorar") + link("#/planes", "Planes");
  if (p) html += link("#/panel", "Mi panel") + `<span class="user-chip">${esc(p.nombre)} · ${ROL[p.rol] || p.rol}</span><button id="logoutBtn" class="btn small ghost">Salir</button>`;
  else html += '<a href="#/login" class="btn small ghost">Ingresar</a><a href="#/registro" class="btn small">Crear cuenta</a>';
  $("#nav").innerHTML = html;
  const lo = $("#logoutBtn");
  if (lo) lo.addEventListener("click", async () => { await logout(); location.hash = "#/"; });
}

async function render() {
  closeModal();
  $("#nav").classList.remove("open");
  const raw = location.hash.slice(1) || "/";
  const [path, qs] = raw.split("?");
  const parts = path.split("/").filter(Boolean), params = new URLSearchParams(qs || "");
  const app = $("#app");
  renderNav();
  app.innerHTML = '<div class="loader">Cargando…</div>';
  try {
    switch (parts[0]) {
      case undefined: await pub.home(app); break;
      case "explorar": await pub.explorar(app, params); break;
      case "promocion": await pub.detalle(app, parts[1]); break;
      case "planes": await pub.planes(app); break;
      case "login": session.user ? (location.hash = "#/panel") : pub.loginView(app); break;
      case "registro": session.user ? (location.hash = "#/panel") : pub.registerView(app, params); break;
      case "panel": {
        if (!session.user || !session.profile) { location.hash = "#/login"; return; }
        const mod = PANELES[session.profile.rol];
        if (!mod) { app.innerHTML = emptyState("Tu cuenta no tiene un rol válido."); return; }
        await mod.render(parts[1] || "resumen", app);
        break;
      }
      default: app.innerHTML = emptyState("Página no encontrada.");
    }
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="card"><h3>No se pudo cargar la página</h3><p class="muted">${esc(e.message || e)}</p>
      <p class="small">Verifica tu configuración de Firebase (js/firebase-config.js), las reglas de Firestore y tu conexión.</p></div>`;
  }
  window.scrollTo(0, 0);
}

$("#menuBtn").addEventListener("click", () => $("#nav").classList.toggle("open"));
window.addEventListener("hashchange", render);
onSessionChange(renderNav);
initAuth().then(render);
