'use strict';
// Controlador de administración (UI-27 a UI-32). Solo arma lo que cada pantalla necesita y llama al
// servicio; no contiene reglas de negocio ni SQL.
const servicio = require('../../../logica/administracion/administracionServicio');
const { ROLES } = require('../../../config/roles');
const { renderizar } = require('../../middleware/vistas');

const actor = (req) => req.session.usuario;
const ROLES_DE_PERSONAL = Object.values(ROLES).filter((r) => r !== ROLES.PROPIETARIO);
const SECRETOS = ['contrasena', 'confirmar', 'nuevaContrasena', 'confirmarContrasena', '_csrf'];

// Datos del formulario que se devuelven a la vista cuando hay un error (nunca contraseñas ni el token).
const datosSeguros = (req) => { const d = { ...(req.body || {}) }; SECRETOS.forEach((c) => delete d[c]); return d; };

// Mensajes de éxito (texto del documento de interfaces). Se guardan en la sesión y se muestran una sola vez
// tras la redirección (los lee el middleware de rutas/administracion.js).
const recordar = (req, aviso, error) => { req.session.avisoAdmin = { aviso: aviso || null, error: error || null }; };
const volverA = (req, res, destino, aviso, error) => { recordar(req, aviso, error); res.redirect(destino); };

// Si el servicio rechaza con un error de usuario (400/404/409), la pantalla se vuelve a mostrar con el mensaje.
function manejar(vista) {
  return async (req, res, next, err) => {
    if (err && err.status && err.status < 500) {
      return vista(req, res, next, { error: err.message, datos: datosSeguros(req) }, err.status);
    }
    return next(err);
  };
}

// ------------------------------------------------------------------ Pantallas (GET)
async function cuentas(req, res, next, extra = {}, estado = 200) {
  try {
    renderizar(res, next, 'administracion/cuentas', { cuentas: await servicio.cuentas(), roles: ROLES_DE_PERSONAL, ...extra }, estado);
  } catch (e) { next(e); }
}

async function cuentaNueva(req, res, next, extra = {}, estado = 200) {
  try {
    renderizar(res, next, 'administracion/cuenta-nueva', { roles: ROLES_DE_PERSONAL, datos: {}, resultado: null, ...extra }, estado);
  } catch (e) { next(e); }
}

// Turnos y ausencias comparten datos; ?idVeterinario= elige a quién se muestra (por defecto, el primero).
async function datosDeTurnos(req) {
  const [turnos, veterinarios] = await servicio.turnos();
  const pedido = Number(req.query && req.query.idVeterinario) || Number(req.body && req.body.idVeterinario);
  const elegido = veterinarios.find((v) => v.idVeterinario === pedido) || veterinarios[0] || null;
  return { turnos, veterinarios, idSeleccionado: elegido ? elegido.idVeterinario : null };
}

async function turnos(req, res, next, extra = {}, estado = 200) {
  try { renderizar(res, next, 'administracion/turnos', { ...(await datosDeTurnos(req)), ...extra }, estado); } catch (e) { next(e); }
}

async function ausencias(req, res, next, extra = {}, estado = 200) {
  try {
    const datos = await datosDeTurnos(req);
    renderizar(res, next, 'administracion/ausencias', { ...datos, citasAfectadas: await servicio.citasAfectadas(datos.turnos), ...extra }, estado);
  } catch (e) { next(e); }
}

async function registrarAusencia(req, res, next) {
  try {
    await servicio.registrarAusencia(req.body, actor(req));
    return volverA(req, res, `/administracion/ausencias?idVeterinario=${Number(req.body.idVeterinario)}`,
      'Ausencia del médico veterinario registrada');
  } catch (e) { return manejar(ausencias)(req, res, next, e); }
}

async function servicios(req, res, next, extra = {}, estado = 200) {
  try {
    const [lista, categorias] = await servicio.servicios();
    renderizar(res, next, 'administracion/servicios', { servicios: lista, categorias, ...extra }, estado);
  } catch (e) { next(e); }
}

async function vacunas(req, res, next, extra = {}, estado = 200) {
  try { renderizar(res, next, 'administracion/vacunas', { vacunas: await servicio.vacunas(), ...extra }, estado); } catch (e) { next(e); }
}

// ------------------------------------------------------------------ Acciones (POST)
async function crearCuenta(req, res, next) {
  try {
    const r = await servicio.crearCuenta(req.body, actor(req));
    return cuentaNueva(req, res, next, { resultado: r, aviso: 'Cuenta del personal guardada correctamente' });
  } catch (e) { return manejar(cuentaNueva)(req, res, next, e); }
}

async function estadoCuenta(req, res, next) {
  try {
    const activar = req.body.Estado === '1';
    await servicio.cambiarEstadoCuenta(req.params.id, activar, actor(req));
    return activar
      ? volverA(req, res, '/administracion/cuentas', 'Cuenta del personal actualizada')
      : volverA(req, res, '/administracion/cuentas', null, 'La cuenta ha sido desactivada; el usuario ya no podrá iniciar sesión');
  } catch (e) { return manejar(cuentas)(req, res, next, e); }
}

async function editarCuenta(req, res, next) {
  try {
    const { desactivada } = await servicio.editarCuenta(req.params.id, req.body, actor(req));
    return volverA(req, res, '/administracion/cuentas', 'Cuenta del personal actualizada',
      desactivada ? 'La cuenta ha sido desactivada; el usuario ya no podrá iniciar sesión' : null);
  } catch (e) { return manejar(cuentas)(req, res, next, e); }
}

async function guardarTurno(req, res, next) {
  try {
    await servicio.guardarTurno(req.body, actor(req));
    return volverA(req, res, `/administracion/turnos?idVeterinario=${Number(req.body.idVeterinario)}`,
      'Turno del médico veterinario guardado correctamente');
  } catch (e) { return manejar(turnos)(req, res, next, e); }
}

async function ausencia(req, res, next) {
  try {
    const marcar = req.body.EstadoAusencia === '1';
    await servicio.ausencia(req.params.id, marcar, actor(req));
    const pantalla = req.body.volver === 'turnos' ? 'turnos' : 'ausencias';
    const idVet = Number(req.body.idVeterinario);
    return volverA(req, res, `/administracion/${pantalla}${idVet > 0 ? `?idVeterinario=${idVet}` : ''}`,
      marcar ? 'Ausencia del médico veterinario registrada' : 'Ausencia del médico veterinario retirada');
  } catch (e) { return manejar(ausencias)(req, res, next, e); }
}

async function guardarServicio(req, res, next) {
  try {
    await servicio.guardarServicio(req.body, actor(req));
    return volverA(req, res, '/administracion/servicios', 'Servicio guardado en el catálogo correctamente');
  } catch (e) { return manejar(servicios)(req, res, next, e); }
}

async function estadoServicio(req, res, next) {
  try {
    await servicio.estadoServicio(req.params.id, req.body.Activo === '1', actor(req));
    return volverA(req, res, '/administracion/servicios', 'Servicio guardado en el catálogo correctamente');
  } catch (e) { return manejar(servicios)(req, res, next, e); }
}

async function guardarVacuna(req, res, next) {
  try {
    await servicio.guardarVacuna(req.body, actor(req));
    return volverA(req, res, '/administracion/vacunas', 'Vacuna guardada correctamente en el catálogo.');
  } catch (e) { return manejar(vacunas)(req, res, next, e); }
}

module.exports = {
  cuentas, cuentaNueva, crearCuenta, estadoCuenta, editarCuenta,
  turnos, guardarTurno, ausencias, ausencia, registrarAusencia,
  servicios, guardarServicio, estadoServicio,
  vacunas, guardarVacuna,
};
