'use strict';
// Registro de auditoria. Cualquier modulo lo usa:  await bitacora.registrar({...}, cx)
// Pasa `cx` si estas dentro de una unidad de trabajo para que la bitacora quede en la misma transaccion.
const repo = require('../../datos/repositorios/bitacoraRepositorio');

const EVENTO = Object.freeze({
  INICIO_SESION: 'INICIO_SESION',
  CIERRE_SESION: 'CIERRE_SESION',
  INTENTO_FALLIDO: 'INTENTO_FALLIDO',
  CUENTA_BLOQUEADA: 'CUENTA_BLOQUEADA',
  ACCESO_DENEGADO: 'ACCESO_DENEGADO',
  CAMBIO_CONTRASENA: 'CAMBIO_CONTRASENA',
  RECUPERACION_SOLICITADA: 'RECUPERACION_SOLICITADA',
});

async function registrar({ idUsuario, tipoEvento, entidadAfectada, descripcion }, cx) {
  if (!idUsuario || !tipoEvento || !entidadAfectada || !descripcion) {
    throw new Error('La bitacora exige idUsuario, tipoEvento, entidadAfectada y descripcion');
  }
  return repo.insertar({ idUsuario, tipoEvento, entidadAfectada, descripcion }, cx);
}

// Para eventos de seguridad: nunca debe romper la peticion si la bitacora falla.
async function registrarSinFallar(evento, cx) {
  try { await registrar(evento, cx); } catch (err) {
    console.error('[Bitacora] No se pudo registrar el evento:', err.message);
  }
}

async function consultar(filtros) { return repo.listar(filtros); }
async function tipos() { return repo.tiposDeEvento(); }

module.exports = { EVENTO, registrar, registrarSinFallar, consultar, tipos };
