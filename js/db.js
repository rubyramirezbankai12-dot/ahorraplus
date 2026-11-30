import { db, auth, collection, getDocs, query, where, addDoc, serverTimestamp } from "./firebase.js";
import { toDate, money } from "./ui.js";

export const CATEGORIAS = ["Restaurantes", "Cafeterías", "Moda", "Tecnología", "Salud y belleza", "Hogar", "Entretenimiento", "Servicios", "Supermercado", "Otros"];

export const PLAN_GRATIS = { id: "gratuito", nombre: "Gratuito", precio: 0, duracionDias: 0, maxPromociones: 2, destacadas: false, descripcion: "Para empezar a publicar tus ofertas." };

export const PLANES_EJEMPLO = [
  { nombre: "Básico", precio: 299, duracionDias: 30, maxPromociones: 10, destacadas: false, activo: true, descripcion: "Más promociones activas y estadísticas completas." },
  { nombre: "Premium", precio: 699, duracionDias: 30, maxPromociones: 50, destacadas: true, activo: true, descripcion: "Promociones destacadas en la página principal." },
  { nombre: "Premium Anual", precio: 6990, duracionDias: 365, maxPromociones: 100, destacadas: true, activo: true, descripcion: "Todo lo de Premium con ahorro anual." }
];

export async function getAll(col, ...constraints) {
  const snap = await getDocs(query(collection(db, col), ...constraints));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export function vigente(p) {
  const now = new Date(), i = toDate(p.fechaInicio), f = toDate(p.fechaVencimiento);
  return (!i || i <= now) && (!f || f >= now);
}

// Estado mostrado: una promoción activa fuera de fechas se muestra como vencida
export const estadoEfectivo = p => (p.estado === "activa" && !vigente(p) ? "vencida" : p.estado);

export function descuentoLabel(p) {
  const v = Number(p.valorDescuento || 0);
  switch (p.tipoDescuento) {
    case "porcentaje": return `${v}% de descuento`;
    case "monto": return `${money(v)} de descuento`;
    case "2x1": return "2x1";
    default: return "Beneficio especial";
  }
}

// Cifra grande y texto corto para dibujar el cupón
export function descuentoParts(p) {
  const v = Number(p.valorDescuento || 0);
  switch (p.tipoDescuento) {
    case "porcentaje": return { big: `${v}%`, small: "de descuento" };
    case "monto": return { big: `$${v.toLocaleString("es-MX")}`, small: "de descuento" };
    case "2x1": return { big: "2×1", small: "en tu compra" };
    default: return { big: "Oferta", small: "especial" };
  }
}

export function genCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const a = new Uint32Array(6);
  crypto.getRandomValues(a);
  return "AHP-" + [...a].map(n => abc[n % abc.length]).join("");
}

export function effectivePlan(est) {
  const vence = toDate(est?.planVence);
  if (est && est.planId && est.planId !== "gratuito" && vence && vence >= new Date()) {
    return { id: est.planId, nombre: est.planNombre, maxPromociones: est.planMaxPromos, destacadas: !!est.planDestacadas, vence };
  }
  return PLAN_GRATIS;
}

export async function planesDisponibles() {
  const planes = await getAll("planes");
  return planes.filter(p => p.activo !== false).sort((a, b) => a.precio - b.precio);
}

export async function getActivePromos() {
  const promos = await getAll("promociones", where("estado", "==", "activa"));
  return promos.filter(vigente);
}

// Registra una visualización (una por promoción y sesión del navegador)
export async function logView(p) {
  const key = "vista_" + p.id;
  try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch { /* sin storage */ }
  try {
    await addDoc(collection(db, "visualizaciones"), {
      promocionId: p.id, establecimientoId: p.establecimientoId,
      usuarioId: auth.currentUser ? auth.currentUser.uid : null, fecha: serverTimestamp()
    });
  } catch (e) { console.warn("No se pudo registrar la visualización", e); }
}