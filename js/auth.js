import {
  auth, db, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, sendPasswordResetEmail, doc, getDoc, setDoc, serverTimestamp
} from "./firebase.js";
import { toast } from "./ui.js";

export const session = { user: null, profile: null, est: null };
let registering = false;
const listeners = new Set();
export const onSessionChange = cb => listeners.add(cb);

async function loadSession(user) {
  session.user = user; session.profile = null; session.est = null;
  if (user) {
    const p = await getDoc(doc(db, "usuarios", user.uid));
    session.profile = p.exists() ? { id: p.id, ...p.data() } : null;
    if (session.profile?.rol === "establecimiento") {
      const e = await getDoc(doc(db, "establecimientos", user.uid));
      session.est = e.exists() ? { id: e.id, ...e.data() } : null;
    }
  }
  listeners.forEach(f => f());
}

export function initAuth() {
  return new Promise(resolve => {
    let first = true;
    onAuthStateChanged(auth, async user => {
      if (registering) return;
      try {
        await loadSession(user);
        if (session.profile && session.profile.activo === false) {
          toast("Tu cuenta está desactivada. Contacta al administrador.", "err");
          await signOut(auth);
          await loadSession(null);
        }
      } catch (e) { console.error(e); }
      if (first) { first = false; resolve(); }
    });
  });
}

export const refreshSession = () => loadSession(auth.currentUser);

export async function login(email, password) {
  await signInWithEmailAndPassword(auth, email, password);
}
export const logout = () => signOut(auth);
export const resetPassword = email => sendPasswordResetEmail(auth, email);

export async function register({ nombre, email, password, rol, negocio }) {
  registering = true;
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    const uid = cred.user.uid;
    await setDoc(doc(db, "usuarios", uid), { nombre, email, rol, activo: true, fechaRegistro: serverTimestamp() });
    if (rol === "establecimiento") {
      await setDoc(doc(db, "establecimientos", uid), {
        nombreComercial: negocio.nombre, descripcion: "", categoria: negocio.categoria,
        ubicacion: "", telefono: "", contactoEmail: email, propietarioId: uid, estado: "activo",
        planId: "gratuito", planNombre: "Gratuito", planMaxPromos: 2, planDestacadas: false, planVence: null,
        fechaRegistro: serverTimestamp()
      });
    }
  } finally { registering = false; }
  await loadSession(auth.currentUser);
}
