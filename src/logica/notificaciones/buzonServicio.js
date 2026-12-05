'use strict';
// Buzon de notificaciones del personal (UI-04, RF-46). Complementa a notificacionesServicio (correos a propietarios).
//
// Que aparece solo (no hay que llamar a nada):
//   - Solicitudes de cita (Cita.Estado = 'Solicitada') para Recepcion.
//   - Correcciones clinicas aprobadas o rechazadas, para el medico que las pidio.
// Lo que SI debe avisar el modulo de citas (cambios, cancelaciones, reasignaciones), dentro de su transaccion:
//   await buzon.avisarCita({ tipo: buzon.TIPO.CANCELACION, idCita, idPropietario, idUsuario,
//                            detalle: 'Cita cancelada: motivo "no puede asistir"' }, cx);
// avisarCita YA registra el evento en la bitacora (con la marca [idCita=N] que usa el buzon para saber quien lo
// hizo y que cambio): no registren ese mismo evento aparte.
const repo = require('../../datos/repositorios/buzonRepositorio');
const bitacora = require('../seguridad/bitacoraServicio');
const { ROLES } = require('../../config/roles');

const TIPO = Object.freeze({
  SOLICITUD: 'Solicitud de cita',
  CAMBIO: 'Cambio de cita',
  CANCELACION: 'Cancelación de cita',
  REASIGNACION: 'Reasignación de cita',
  CORRECCION_APROBADA: 'Corrección aprobada',
  CORRECCION_RECHAZADA: 'Corrección rechazada',
});
const TIPOS_CITA = [TIPO.SOLICITUD, TIPO.CAMBIO, TIPO.CANCELACION, TIPO.REASIGNACION];

// A donde lleva el boton de cada aviso. Si D o E usan otras rutas, se cambian aqui.
const DESTINO = Object.freeze({
  solicitudes: '/citas/solicitudes',
  agendaRecepcion: '/citas/agenda',
  agendaMedico: '/clinica/agenda',
  expediente: (idPaciente) => `/clinica/expedientes/${idPaciente}`,
});

// Lo que se ve en pantalla (documento UI-04): Pendiente / Atendida.
const VISIBLE = Object.freeze({ [repo.ESTADO.POR_ATENDER]: 'Pendiente', [repo.ESTADO.ATENDIDA]: 'Atendida' });
const INTERNO = Object.freeze({ Pendiente: repo.ESTADO.POR_ATENDER, Atendida: repo.ESTADO.ATENDIDA });

const fecha = (f) => (f ? String(f).slice(0, 10).split('-').reverse().join('/') : '');
const hora = (h) => (h ? String(h).slice(0, 5) : '');
const fechaHora = (fh) => (fh ? `${fecha(fh)} ${String(fh).slice(11, 16)}` : '');

function falla(mensaje, status) { const e = new Error(mensaje); e.status = status; return e; }

function perfilDe(rol) {
  if (rol === ROLES.RECEPCIONISTA) return 'recepcion';
  if (rol === ROLES.MEDICO) return 'medico';
  throw falla('Este rol no tiene buzón de notificaciones.', 403);
}

async function avisarCita({ tipo, idCita, idPropietario, idUsuario, detalle }, cx) {
  if (!TIPOS_CITA.includes(tipo)) throw new Error(`Tipo de aviso de cita desconocido: ${tipo}`);
  if (!idCita || !idPropietario || !idUsuario || !detalle) {
    throw new Error('avisarCita exige idCita, idPropietario, idUsuario y detalle');
  }
  // Primero la bitacora y luego el aviso: el buzon busca el evento anterior o igual a la fecha del aviso.
  await bitacora.registrar({
    idUsuario, tipoEvento: tipo, entidadAfectada: 'Cita', descripcion: `${detalle} [idCita=${idCita}]`,
  }, cx);
  return repo.insertar({ idPropietario, idCita, tipo }, cx);
}

// Da a cada fila el formato que necesita la pantalla.
function presentar(f, perfil) {
  const esCorreccion = f.Tipo === TIPO.CORRECCION_APROBADA || f.Tipo === TIPO.CORRECCION_RECHAZADA;
  const mascota = f.mascota || 'sin nombre';
  let titulo = `${f.Tipo} (${mascota})`;
  let urlDestino = perfil === 'medico' ? DESTINO.agendaMedico : DESTINO.agendaRecepcion;
  let textoAccion = 'Ir a la agenda';

  if (f.Tipo === TIPO.SOLICITUD) {
    titulo = `Nueva solicitud para ${mascota}`;
    urlDestino = DESTINO.solicitudes;
    textoAccion = 'Revisar solicitud';
  } else if (esCorreccion) {
    titulo = `${f.Tipo} (${mascota})`;
    urlDestino = f.idPaciente ? DESTINO.expediente(f.idPaciente) : DESTINO.agendaMedico;
    textoAccion = 'Abrir expediente';
  }

  const { estadoInterno, ...resto } = f;
  return {
    ...resto,
    estado: VISIBLE[estadoInterno] || estadoInterno,
    atendible: estadoInterno === repo.ESTADO.POR_ATENDER,
    titulo,
    fechaHora: fechaHora(f.FechaHoraEmision),
    fechaCita: f.Fecha ? `${fecha(f.Fecha)} ${hora(f.Hora)}`.trim() : '',
    realizadoPor: f.realizadoPor || 'No disponible',
    detalle: f.detalle || '',
    urlDestino,
    textoAccion,
  };
}

/** `estado`: 'Pendiente' | 'Atendida' | vacio (todos). Devuelve los avisos con el estado en palabras del documento. */
async function listar({ rol, idUsuario, estado }) {
  const perfil = perfilDe(rol);
  if (estado && !INTERNO[estado]) throw falla('Estado no válido.', 400);
  // Si la sincronizacion falla, el buzon se muestra igual con lo que ya estaba guardado.
  await repo.sincronizar().catch((err) => console.error('[Buzón] No se pudo sincronizar:', err.message));
  const filas = await repo.listar({ perfil, idUsuario, estado: estado ? INTERNO[estado] : undefined });
  return filas.map((f) => presentar(f, perfil));
}

async function marcarAtendida({ rol, idUsuario, idNotificacion }) {
  const perfil = perfilDe(rol);
  const id = Number(idNotificacion);
  if (!Number.isInteger(id) || id <= 0) throw falla('Aviso no válido.', 400);
  const visibles = await repo.listar({ perfil, idUsuario, idNotificacion: id, limite: 1 });
  if (visibles.length === 0) throw falla('No tiene acceso a este aviso.', 403);
  await repo.marcarAtendida(id); // si ya estaba atendida no pasa nada
}

module.exports = { TIPO, DESTINO, avisarCita, listar, marcarAtendida };
