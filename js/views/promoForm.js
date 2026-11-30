import { session } from "../auth.js";
import { db, doc, addDoc, updateDoc, collection, serverTimestamp, Timestamp } from "../firebase.js";
import { effectivePlan } from "../db.js";
import { $, esc, toast, openModal, closeModal, errMsg, setBusy, dateInput } from "../ui.js";

// Formulario de alta/edición de promoción (establecimiento y administrador)
export function openPromoForm({ promo = null, est = null, admin = false, count = 0, onSaved }) {
  const p = promo || {};
  if (!promo && !admin) {
    const plan = effectivePlan(est);
    if (count >= plan.maxPromociones) {
      toast(`Tu plan "${plan.nombre}" permite ${plan.maxPromociones} promociones activas o pendientes. Mejora tu plan para publicar más.`, "err");
      return;
    }
  }
  const tipos = [["porcentaje", "Porcentaje (%)"], ["monto", "Monto fijo ($)"], ["2x1", "2x1"], ["otro", "Otro beneficio"]];
  const m = openModal(`<h2>${promo ? "Editar" : "Nueva"} promoción</h2>
    <form id="pf">
      <label>Nombre de la promoción</label><input name="titulo" required maxlength="80" value="${esc(p.titulo)}">
      <label>Descripción</label><textarea name="descripcion" rows="3" required>${esc(p.descripcion)}</textarea>
      <div class="form-row"><div><label>Tipo de descuento</label><select name="tipoDescuento">${tipos.map(([v, l]) => `<option value="${v}" ${p.tipoDescuento === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div><label>Valor</label><input name="valorDescuento" type="number" min="0" step="any" value="${esc(p.valorDescuento ?? "")}"></div></div>
      <label>Condiciones</label><textarea name="condiciones" rows="2">${esc(p.condiciones)}</textarea>
      <div class="form-row"><div><label>Inicio</label><input name="fechaInicio" type="date" required value="${dateInput(p.fechaInicio)}"></div>
      <div><label>Vencimiento</label><input name="fechaVencimiento" type="date" required value="${dateInput(p.fechaVencimiento)}"></div></div>
      ${admin ? `<label class="check"><input type="checkbox" name="destacada" ${p.destacada ? "checked" : ""}> Promoción destacada</label>` : '<p class="small muted">Las promociones nuevas o editadas quedan <strong>pendientes</strong> hasta que el administrador las apruebe.</p>'}
      <div class="row-between" style="margin-top:1rem"><button type="button" class="btn ghost" id="cancel">Cancelar</button><button class="btn">Guardar</button></div>
    </form>`);
  $("#cancel", m).addEventListener("click", closeModal);
  $("#pf", m).addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target, btn = $("button.btn:not(.ghost)", f);
    const ini = new Date(f.fechaInicio.value + "T00:00:00"), fin = new Date(f.fechaVencimiento.value + "T23:59:59");
    if (fin < ini) return toast("La fecha de vencimiento debe ser posterior al inicio.", "err");
    const tipo = f.tipoDescuento.value, val = Number(f.valorDescuento.value || 0);
    if ((tipo === "porcentaje" || tipo === "monto") && val <= 0) return toast("Indica el valor del descuento.", "err");
    if (tipo === "porcentaje" && val > 100) return toast("El porcentaje no puede ser mayor a 100.", "err");
    const data = {
      titulo: f.titulo.value.trim(), descripcion: f.descripcion.value.trim(), tipoDescuento: tipo,
      valorDescuento: val, condiciones: f.condiciones.value.trim(),
      fechaInicio: Timestamp.fromDate(ini), fechaVencimiento: Timestamp.fromDate(fin)
    };
    setBusy(btn, true);
    try {
      if (admin) {
        await updateDoc(doc(db, "promociones", promo.id), { ...data, destacada: f.destacada.checked });
      } else if (promo) {
        await updateDoc(doc(db, "promociones", promo.id), { ...data, estado: "pendiente", destacada: false });
      } else {
        await addDoc(collection(db, "promociones"), {
          ...data, estado: "pendiente", destacada: false, establecimientoId: session.user.uid,
          establecimientoNombre: est.nombreComercial, categoria: est.categoria, creadoEn: serverTimestamp()
        });
      }
      closeModal(); toast("Promoción guardada."); onSaved && onSaved();
    } catch (err) { setBusy(btn, false); toast(errMsg(err), "err"); }
  });
}
