# AhorraPlus

Plataforma web de ofertas, descuentos y recompensas comerciales. Frontend en HTML + JavaScript (módulos ES, sin paso de compilación) con **Firebase Authentication** y **Cloud Firestore**.

## Roles y dashboards

| Rol | Panel (`#/panel`) |
|---|---|
| **Consumidor** | Resumen personal (códigos obtenidos/canjeados, categorías, sugerencias) y listado de "Mis códigos". |
| **Establecimiento** | Resumen con estadísticas, gestión de promociones, generación y validación de códigos, datos del negocio y contratación de plan. |
| **Administrador** | Indicadores generales, usuarios, establecimientos, aprobación de promociones, planes comerciales y reportes. |

Pantallas públicas: inicio, explorar, detalle de promoción, planes comerciales, inicio de sesión y registro.

## Puesta en marcha

1. Crea un proyecto en [Firebase Console](https://console.firebase.google.com).
2. **Authentication** → Método de acceso → habilita *Correo electrónico/contraseña*.
3. **Firestore Database** → crea la base de datos.
4. Configuración del proyecto → agrega una **app web** y copia el objeto de configuración en `js/firebase-config.js`.
5. Publica las reglas de seguridad:
   ```
   npm i -g firebase-tools
   firebase login
   firebase use --add          # elige tu proyecto
   firebase deploy --only firestore:rules
   ```
6. Ejecuta localmente (los módulos ES requieren servidor HTTP, no `file://`):
   ```
   python3 -m http.server 8000     # y abre http://localhost:8000
   # o bien: firebase serve
   ```
   Para publicar: `firebase deploy --only hosting`.

## Crear el primer administrador

Por seguridad nadie puede registrarse como admin desde la app:

1. Regístrate normalmente como consumidor.
2. En Firestore → colección `usuarios` → documento con tu UID → cambia el campo `rol` a `admin`.
3. Vuelve a iniciar sesión y entra en **Planes comerciales → Cargar planes de ejemplo**.

## Colecciones de Firestore

- `usuarios`: nombre, email, rol, activo, fechaRegistro
- `establecimientos` (id = uid del dueño): nombreComercial, descripcion, categoria, ubicacion, telefono, contactoEmail, estado, plan contratado (planId, planNombre, planMaxPromos, planDestacadas, planVence)
- `promociones`: titulo, descripcion, tipoDescuento, valorDescuento, condiciones, fechaInicio, fechaVencimiento, estado (`pendiente`/`activa`/`rechazada`/`desactivada`), destacada, establecimientoId
- `canjes`: codigo, promocionId, usuarioId, establecimientoId, estado (`generado`/`utilizado`), fechaGeneracion, fechaUso
- `suscripciones`: establecimientoId, planId, planNombre, precio, fechaInicio, fechaVigencia, estado
- `visualizaciones`: promocionId, establecimientoId, usuarioId, fecha
- `planes`: nombre, precio, duracionDias, maxPromociones, destacadas, activo

## Flujo principal

1. El negocio publica una promoción → queda **pendiente**.
2. El administrador la **aprueba** (se marca destacada si el plan del negocio lo incluye) o la rechaza.
3. El consumidor la ve, abre el detalle (se registra una visualización) y **obtiene un código** `AHP-XXXXXX`.
4. En el negocio, el código se **valida** en *Códigos de canje* y pasa a `utilizado`.

## Limitaciones conocidas (siguientes pasos)

- El **pago de planes es simulado**: el negocio escribe su propia suscripción. En producción, usa una pasarela (Stripe, Mercado Pago) y una Cloud Function que escriba la suscripción y el plan tras confirmar el pago.
- Los indicadores se calculan en el cliente leyendo las colecciones; con mucho volumen conviene mantener contadores agregados (Cloud Functions o `increment()`).
- El estado "vencida" se calcula por fechas al mostrar; no hay tarea programada que cambie el estado en la base de datos.
- Desactivar un usuario bloquea su acceso desde la app, pero no deshabilita su cuenta en Firebase Auth.
