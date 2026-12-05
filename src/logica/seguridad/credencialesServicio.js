'use strict';
// Altas de cuenta con contraseña temporal y cambio de contraseña (RNF-07).
//
// Una cuenta nueva (personal o propietario) se crea con una contraseña temporal. En la bitacora queda
// el evento CONTRASENA_TEMPORAL y, mientras no haya un CAMBIO_CONTRASENA posterior, el sistema obliga
// a la persona a elegir una contraseña propia en su primer ingreso (ver middleware y /cambiar-contrasena).
//
// Uso desde otros modulos (UI-28 cuentas del personal, UI-05 propietario, UI-29 restablecer):
//   const { contrasenaTemporal, idUsuario } = await credenciales.crearCuentaConTemporal(
//     { nombreRol: ROLES.MEDICO, correo, nombrecompleto, actor: req.session.usuario }, cx);
//   // Mostrar la contraseña temporal UNA sola vez a quien da de alta la cuenta; no se guarda en texto plano.
const { ejecutar } = require('../../datos/unidadDeTrabajo');
const usuarios = require('../../datos/repositorios/usuarioRepositorio');
const bitacora = require('./bitacoraServicio');
const seguridad = require('./seguridadServicio');
const { ROLES } = require('../../config/roles');

function falla(mensaje, status = 400) { const e = new Error(mensaje); e.status = status; return e; }

/** Crea la cuenta y deja la marca de cambio obligatorio. Si recibe `cx` participa en esa transaccion. */
async function crearCuentaConTemporal({ nombreRol, correo, nombrecompleto, actor }, cx) {
  if (!cx) return ejecutar((conexion) => crearCuentaConTemporal({ nombreRol, correo, nombrecompleto, actor }, conexion));
  if (!Object.values(ROLES).includes(nombreRol)) throw falla(`Rol desconocido: "${nombreRol}"`);
  if (!actor || !actor.idUsuario) throw falla('Se requiere el usuario que da de alta la cuenta');

  const correoNormal = String(correo).trim().toLowerCase();
  if (await usuarios.buscarPorCorreo(correoNormal, cx)) throw falla('Ya existe una cuenta con ese correo.', 409);

  const contrasenaTemporal = seguridad.generarContrasenaTemporal();
  const idUsuario = await usuarios.crear({
    nombreRol, correo: correoNormal, nombrecompleto, contrasenaHash: await seguridad.cifrarContrasena(contrasenaTemporal),
  }, cx);
  if (!idUsuario) throw falla('No se pudo crear la cuenta (¿el rol existe en la tabla Rol?)', 500);

  // Se usa registrar (no registrarSinFallar): si la bitacora falla, se revierte todo. Sin el evento no habria marca.
  await bitacora.registrar({
    idUsuario: actor.idUsuario, tipoEvento: bitacora.EVENTO.CUENTA_CREADA, entidadAfectada: 'Usuario',
    descripcion: `Cuenta creada para ${correoNormal} con rol ${nombreRol} (idUsuario=${idUsuario})`,
  }, cx);
  await bitacora.registrar({
    idUsuario, tipoEvento: bitacora.EVENTO.CONTRASENA_TEMPORAL, entidadAfectada: 'Usuario',
    descripcion: `Contraseña temporal asignada por ${actor.nombre || actor.idUsuario}; debe cambiarla en su primer ingreso`,
  }, cx);
  return { idUsuario, contrasenaTemporal };
}

/** Asigna una nueva contraseña temporal a una cuenta existente (olvido, desbloqueo manual). */
async function asignarTemporal({ idUsuario, actor }, cx) {
  if (!cx) return ejecutar((conexion) => asignarTemporal({ idUsuario, actor }, conexion));
  if (!actor || !actor.idUsuario) throw falla('Se requiere el usuario que asigna la contraseña');
  const u = await usuarios.buscarPorId(idUsuario, cx);
  if (!u) throw falla('La cuenta no existe.', 404);

  const contrasenaTemporal = seguridad.generarContrasenaTemporal();
  await usuarios.actualizarContrasena(idUsuario, await seguridad.cifrarContrasena(contrasenaTemporal), cx);
  await bitacora.registrar({
    idUsuario, tipoEvento: bitacora.EVENTO.CONTRASENA_TEMPORAL, entidadAfectada: 'Usuario',
    descripcion: `Contraseña temporal asignada por ${actor.nombre || actor.idUsuario}; debe cambiarla en su primer ingreso`,
  }, cx);
  seguridad.reiniciarIntentos();
  return { contrasenaTemporal };
}

/**
 * La persona elige su propia contraseña. Devuelve { ok:true } o { ok:false, motivo:'corta'|'igual' }.
 * Deja CAMBIO_CONTRASENA en la bitacora, lo que quita la marca de cambio obligatorio.
 */
async function cambiarContrasena(idUsuario, nueva) {
  if (!seguridad.contrasenaValida(nueva)) return { ok: false, motivo: 'corta' };
  return ejecutar(async (cx) => {
    const u = await usuarios.buscarPorId(idUsuario, cx);
    if (!u || !u.Estado) throw falla('La cuenta no está disponible.', 403);
    if (await seguridad.verificarContrasena(nueva, u.contrasena)) return { ok: false, motivo: 'igual' };

    await usuarios.actualizarContrasena(idUsuario, await seguridad.cifrarContrasena(nueva), cx);
    await bitacora.registrar({
      idUsuario, tipoEvento: bitacora.EVENTO.CAMBIO_CONTRASENA, entidadAfectada: 'Usuario',
      descripcion: 'La persona cambió su contraseña',
    }, cx);
    return { ok: true };
  });
}

module.exports = { crearCuentaConTemporal, asignarTemporal, cambiarContrasena };
