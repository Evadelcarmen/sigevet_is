# SIGEVET – Guía para el equipo (B, C, D y E)

La base ya está lista y desplegada: https://sigevet.alwaysdata.net/salud responde `ok`. Esta guía dice qué hacer ahora y las reglas que todos deben seguir.

## 1. Primeros pasos (todos, hoy)
1. `git clone https://github.com/Evadelcarmen/sigevet_is.git` y entrar a la carpeta. **No lo guarden en OneDrive**: causa errores con `node_modules`.
2. `npm install`
3. Copiar `.env.example` a `.env` y llenarlo con **su propia** base de datos local o la de pruebas que indique A. Nunca usar la base de producción.
4. `npm run bd:cargar` (crea las 17 tablas, los 6 roles y 5 categorías de servicio).
5. `npm test` debe pasar completo antes de empezar.
6. `npm run dev` y abrir http://localhost:3000/salud
7. Trabajar en una rama: `git checkout -b feature/nombre-corto`. Se une a `main` con pull request revisado por otro integrante.

## 2. Qué hace cada quien

| Persona | Pantallas | Entrega |
|---|---|---|
| **B** | UI-23, 27, 28, 29, 30, 31, 32 | **Primero** (los demás dependen de esto): `public/` (paleta Pantone, Arial), `vistas/parciales` (menú por rol, encabezado, alertas, modales) y las vistas que A ya espera (sección 3). Después el módulo `administracion/`: cuentas, turnos, ausencias, servicios y catálogo de vacunas. |
| **C** | UI-05, 06, 07, 08, 15, 16 | Módulo `personas/`: registro, búsqueda, duplicados, titularidad y unificación de expedientes. Portal del propietario: Mis citas y Mis datos. |
| **D** | UI-09, 10, 11, 12, 13, 14 | Módulos `citas/` y `estados/` con los 7 estados. Disponibilidad y traslape, solicitudes, cancelar, modificar, reasignar y seguimiento de revisiones. |
| **E** | UI-17, 18, 19, 20, 21, 22, 25 | Módulo `clinica/`: agenda del médico, antecedentes, historial, consulta, correcciones, vacunación y revisión de correcciones del director. |

**Orden sugerido.** B entrega layout y vistas de seguridad en los primeros días. C, D y E empiezan con vistas estáticas y con los repositorios de sus tablas. D necesita antes los repositorios de propietarios y pacientes (C) y los de servicios y turnos (B), así que esos van primero.

**Lo que A ya dejó hecho** (no lo reescriban): inicio y cierre de sesión, recuperación de contraseña, bloqueo tras 5 intentos, sesión, roles, titularidad del propietario, CSRF, bitácora, cola de correos, recordatorios, reportes (UI-24) y consulta de bitácora (UI-26).

## 3. Vistas que B debe crear primero (A ya las usa)
`seguridad/login`, `seguridad/recuperar`, `seguridad/restablecer`, `seguridad/cambiar` (cambio obligatorio de contraseña), `parciales/error`, `panel/director`, `panel/medico`, `panel/recepcionista`, `panel/asistente`, `panel/administrador`, `panel/propietario`, `reportes/index` y `reportes/bitacora`.
La vista del buzón (`notificaciones/buzon`, UI-04) ya la hizo A como página completa; B puede envolverla después con su layout y menú. Mientras no existan las demás, la ruta muestra "[Pendiente] Falta la vista…" con los datos que recibe. Los datos de cada vista están en `src/presentacion/rutas/seguridad.js`, `panel.js`, `reportes.js` y `bitacora.js`. Los mensajes exactos están en `src/config/mensajes.js`.

## 4. Reglas obligatorias

### Base de datos
- **No se cambian tablas ni campos.** El diseño está cerrado. Si necesitan un dato que no existe, avisen a A; no hagan `ALTER TABLE`.
- Todo el SQL va **solo** en `src/datos/repositorios/`. Ni controladores ni servicios escriben SQL.
- Siempre con parámetros con nombre (`:idCita`), **nunca** concatenando texto en la consulta (evita inyección SQL).
- Los repositorios aceptan `cx` como último parámetro (`cx = pool`) para poder participar en una transacción.
- Nunca se borran consultas, vacunas ni la bitácora. Las correcciones clínicas van como enmienda.
- Estados de la cita (exactos): `Solicitada`, `Confirmada`, `En espera`, `En atención`, `Finalizada`, `Cancelada`, `No presentada`.
- `Notificacion.EstadoEnvio` lo manejan los servicios de A: `Pendiente`/`Enviado`/`Error` para correos a propietarios y `Por atender`/`Atendida` para el buzón del personal (UI-04). No escriban en esa tabla directamente: usen `notificaciones.encolar(...)` o `buzon.avisarCita(...)`.
- `Servicio.idCategoria` es obligatorio: el catálogo de servicios debe pedir la categoría.
- `Consulta` no tiene campo "Observaciones": usen `Signos`. Alergias y tratamientos vigentes están en `Expediente_Clinico`, no en `Consulta`.

### Roles y permisos
- Los roles **siempre** se importan: `const { ROLES } = require('../../config/roles');`. Nunca escribir `'Director'` o `'Administrador'` a mano: no coinciden con la BD y el sistema lanza error.
- Cada ruta protegida lleva sus filtros en este orden:
```js
router.use('/citas', requerirSesion, requerirRol(ROLES.RECEPCIONISTA, ROLES.PROPIETARIO), require('./citas'));
// y en las rutas con id de mascota o cita del propietario:
router.get('/:idCita', requerirDuenoCita('idCita'), controlador);
```
- Un **Propietario solo ve sus mascotas y sus citas**: usen `requerirDuenoPaciente()` / `requerirDuenoCita()`.
- El personal no médico no ve diagnósticos ni tratamientos.
- Para agregar su módulo, descomenten y ajusten su línea en `src/presentacion/rutas/index.js`. Cada quien edita **solo su línea**, para evitar conflictos.

### Formularios y vistas
- Todo formulario POST lleva el token CSRF o será rechazado con 403:
```html
<form method="post" action="/citas/nueva">
  <input type="hidden" name="_csrf" value="<%= csrfToken %>">
  ...
</form>
```
- Para `fetch`/AJAX: cabecera `X-CSRF-Token` con el mismo valor.
- Validar con `express-validator` y pasar `validarCampos('ruta/de/la/vista')` para mostrar errores. Esa función ya quita contraseñas y token.
- **Los textos y mensajes se copian del documento de interfaces**, no de las capturas. Cuidado con la ortografía (RNF-30).
- Fechas en formato local (DD/MM/AAAA) y hora oficial del servidor (America/Mexico_City). No usar la hora del navegador.
- Responsivo (computadora, tableta y celular) y colores del catálogo Pantone.

### Transacciones (unidad de trabajo)
Cualquier operación de **varios pasos** (por ejemplo cancelar una cita: guardar, bitácora, aviso al personal y correo al propietario) va dentro de **una** transacción. Si algo falla, no se guarda nada:
```js
const { ejecutar } = require('../../datos/unidadDeTrabajo');
const buzon = require('../notificaciones/buzonServicio');
const notificaciones = require('../notificaciones/notificacionesServicio');
const citasRepo = require('../../datos/repositorios/citasRepositorio');

async function cancelarCita(idCita, motivo, usuario) {
  return ejecutar(async (cx) => {
    const cita = await citasRepo.buscarPorId(idCita, cx);          // pasar siempre cx
    await citasRepo.cambiarEstado(idCita, 'Cancelada', cx);
    // 1) bitácora + aviso al buzón del personal (UI-04), en un solo paso:
    await buzon.avisarCita({
      tipo: buzon.TIPO.CANCELACION, idCita, idPropietario: cita.idPropietario,
      idUsuario: usuario.idUsuario, detalle: `Cita cancelada: ${motivo}`,
    }, cx);
    // 2) correo al propietario (lo envía el proceso en segundo plano):
    await notificaciones.encolar({
      idPropietario: cita.idPropietario, idCita, tipo: notificaciones.TIPO.CITA_CANCELADA,
    }, cx);
  });
}
```
Reglas de la transacción:
- **No se envían correos dentro del flujo.** Solo `encolar(...)`; el envío lo hace un proceso en segundo plano (cada 2 minutos). Si el correo falla, la cita se guarda igual.
- Todo lo que se haga con `cx` participa en la transacción; lo que se haga con el `pool` directo no.
- Tipos de correo (`notificaciones.TIPO`): `CITA_CONFIRMADA`, `CITA_MODIFICADA`, `CITA_CANCELADA`, `CITA_RECHAZADA`, `RECORDATORIO`, `RECOMENDACION_REVISION`.
- Tipos de aviso del buzón (`buzon.TIPO`): `SOLICITUD`, `CAMBIO`, `CANCELACION`, `REASIGNACION` (citas) y `CORRECCION_APROBADA`, `CORRECCION_RECHAZADA` (clínica). Si necesitan otro, pídanlo a A.
- Los correos solo llevan datos operativos (mascota, servicio, fecha, hora y médico). **Nunca** diagnósticos ni información médica.

### Buzón de notificaciones (UI-04, ruta `/notificaciones`) — D y E
El buzón de Recepción y de los médicos **se mantiene al día solo** en dos casos, sin que nadie llame a nada:
- **Solicitudes de cita:** toda cita en estado `Solicitada` aparece en el buzón de Recepción, y pasa a "Atendida" sola cuando la cita deja de estar `Solicitada` (confirmada o rechazada).
- **Correcciones clínicas:** cada enmienda `Aprobada` o `Rechazada` aparece en el buzón del médico que la pidió. Solo necesitan guardar la enmienda con su `Estado` y su `idUsuario` (quien la resolvió).

**D (citas)** debe avisar **cambios, cancelaciones y reasignaciones** (y, si quieren, solicitudes) dentro de su transacción:
```js
await buzon.avisarCita({
  tipo: buzon.TIPO.CAMBIO,                 // SOLICITUD | CAMBIO | CANCELACION | REASIGNACION
  idCita, idPropietario, idUsuario: usuario.idUsuario,
  detalle: 'Cita reprogramada: del 10/12 10:00 al 11/12 09:30',   // qué cambió (RF-46)
}, cx);
```
Esa función **ya registra el evento en la bitácora** (con la marca `[idCita=N]` que el buzón usa para mostrar "Realizado por" y "qué cambió"): **no registren ese mismo evento aparte.** Si no llaman a `avisarCita`, ese cambio no aparece en el buzón.

Quién ve qué: Recepción ve los avisos de citas; el médico ve los de **sus** citas y las respuestas a sus correcciones. "Atendida" es compartida: si Recepción atiende un aviso, también aparece atendido al médico de esa cita. El estado se guarda en la base de datos, así que no se pierde al cerrar sesión.

Los botones de cada aviso llevan a `/citas/solicitudes`, `/citas/agenda`, `/clinica/agenda` y `/clinica/expedientes/<idPaciente>`. Si usan otras rutas, avisen a A para cambiar `DESTINO` en `buzonServicio.js`.

### Cuentas y contraseñas temporales (RNF-07) — B (UI-28, UI-29) y C (UI-05)
Toda cuenta nueva se crea con una **contraseña temporal** y la persona está obligada a cambiarla en su primer ingreso. No creen usuarios con `usuarios.crear` ni escriban contraseñas a mano; usen:
```js
const credenciales = require('../seguridad/credencialesServicio');
const { idUsuario, contrasenaTemporal } = await credenciales.crearCuentaConTemporal(
  { nombreRol: ROLES.MEDICO, correo, nombrecompleto, actor: req.session.usuario }, cx);   // cx opcional
// Restablecer una cuenta existente (UI-29):
const { contrasenaTemporal } = await credenciales.asignarTemporal({ idUsuario, actor: req.session.usuario }, cx);
```
- Muestren la `contrasenaTemporal` **una sola vez** en pantalla a quien da de alta la cuenta (no se guarda en texto plano ni se puede volver a ver). No la envíen por correo ni la escriban en la bitácora.
- Dentro de una transacción pasen `cx`; si no pasan `cx`, la función abre la suya.
- El cambio obligatorio lo hace A solo: al iniciar sesión redirige a `/cambiar-contrasena` y bloquea todas las demás rutas hasta que la persona elija una contraseña nueva. Las rutas de ustedes no tienen que hacer nada, siempre que usen `requerirSesion`.
- B hace la vista `seguridad/cambiar` (campos `nuevaContrasena` y `confirmarContrasena`, más `_csrf`; recibe `errores` y `obligatorio`).

### Bitácora
- Registren con `bitacora.registrar({ idUsuario, tipoEvento, entidadAfectada, descripcion }, cx)`.
- `entidadAfectada`: la tabla o módulo (`Cita`, `Paciente`, `Propietario`, `Consulta`…).
- `descripcion`: qué pasó e incluya el id, por ejemplo `Cambio de horario de cita idCita=5`. Sin contraseñas ni datos médicos.
- Los eventos de citas con aviso al personal se registran con `buzon.avisarCita` (ver arriba). Se registran: altas, cambios y bajas de cuentas; cambios de titularidad; creación, modificación, cancelación y reasignación de citas; correcciones clínicas y su aprobación o rechazo; cambios en catálogos y turnos.

### Seguridad
- **Nunca** subir `.env`, contraseñas ni capturas con secretos al repositorio o al grupo.
- Cada quien usa su propio `.env`.
- Contraseñas con mínimo 8 caracteres, cifradas con `seguridadServicio.cifrarContrasena()`. Nunca en texto plano.
- Los errores de login no revelan si un correo existe.
- No ejecutar `npm audit fix --force`. Antes de instalar un paquete nuevo, avisen a A.

### Pruebas
- Cada módulo agrega su archivo `tests/<modulo>.test.js` con Jest. Ejemplos en `tests/seguridad.test.js` (servicios con repositorios simulados) y `tests/rutas.test.js` (rutas con Supertest).
- Antes de abrir un pull request: `npm test` debe pasar completo.

### Git
- Una rama por tarea (`feature/citas-disponibilidad`), commits pequeños con mensajes claros, `main` protegida.
- Un pull request se une solo después de que otro integrante lo revise.
- Si van a editar un archivo compartido (`rutas/index.js`, `package.json`, `config/`), avisen antes en el grupo.

## 5. Contratos entre módulos
Para no esperarse unos a otros, acuerden estas funciones antes de programar. Quien las construye las publica en el grupo con sus parámetros:
- `personas.buscarPaciente(idPaciente)`, `personas.buscarPropietario(idPropietario)`: de C, las usan D y E.
- `citas.disponibilidad(idVeterinario, fecha, duracion)` y `citas.cambiarEstado(idCita, estado, usuario, cx)`: de D, las usa E para pasar la cita a "En atención" y "Finalizada".
- `administracion.servicios()` y `administracion.turnos(idVeterinario)`: de B, las usa D.
- `notificaciones.encolar(...)`, `buzon.avisarCita(...)`, `credenciales.crearCuentaConTemporal(...)` y `bitacora.registrar(...)`: de A, ya existen.

## 6. Cuándo avisar a A
- Necesitan un tipo de aviso o evento nuevo.
- Algo del esquema no alcanza para una pantalla (**no lo cambien ustedes**).
- Falla el despliegue, el correo o la conexión a la base.
- Quieren agregar un paquete o cambiar `app.js`, `server.js` o `config/`.
