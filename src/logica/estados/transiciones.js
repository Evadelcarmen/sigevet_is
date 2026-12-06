'use strict';
// Reglas de cambio de estado de una cita (patron Estado, tabla "Control por estado" del diseno).
// No usa SQL ni conexion: solo decide si un cambio es valido. El servicio que la use debe
// guardar el cambio, la bitacora y el aviso dentro de una misma unidad de trabajo.
const { ROLES } = require('../../config/roles');

const ESTADO = Object.freeze({
  SOLICITADA: 'Solicitada',
  CONFIRMADA: 'Confirmada',
  EN_ESPERA: 'En espera',
  EN_ATENCION: 'En atención',
  FINALIZADA: 'Finalizada',
  CANCELADA: 'Cancelada',
  NO_PRESENTADA: 'No presentada',
});

// Citas que todavia se pueden modificar, cancelar o reasignar (UI-11 y UI-13).
const ESTADOS_ACTIVOS = Object.freeze([ESTADO.SOLICITADA, ESTADO.CONFIRMADA]);

// Mexico no usa horario de verano desde 2022: la Ciudad de Mexico es UTC-6 todo el ano.
const DESFASE_MX = '-06:00';
const MS_POR_HORA = 60 * 60 * 1000;
const HORAS_MINIMAS_CANCELACION_PROPIETARIO = 24;

const MENSAJES = Object.freeze({
  TRANSICION_INVALIDA: 'El cambio de estado solicitado no es válido para esta cita.',
  SIN_PERMISO: 'No tiene permiso para realizar este cambio de estado.',
  MOTIVO_REQUERIDO: 'Debe indicar el motivo del rechazo.',
  NO_PRESENTADA_ANTES: "No es posible marcar como 'No presentada' una cita antes de su hora programada.",
  CANCELAR_SIN_ANTICIPACION: 'No es posible cancelar la cita con menos de 24 horas de anticipación; comuníquese con Recepción.',
});

// Cada regla es un cambio permitido y quien puede hacerlo.
const REGLAS = Object.freeze([
  { de: [ESTADO.SOLICITADA], a: ESTADO.CONFIRMADA, roles: [ROLES.RECEPCIONISTA] },
  { de: [ESTADO.SOLICITADA, ESTADO.CONFIRMADA], a: ESTADO.CANCELADA, roles: [ROLES.RECEPCIONISTA, ROLES.PROPIETARIO] },
  { de: [ESTADO.CONFIRMADA], a: ESTADO.EN_ESPERA, roles: [ROLES.RECEPCIONISTA] },
  { de: [ESTADO.CONFIRMADA], a: ESTADO.NO_PRESENTADA, roles: [ROLES.RECEPCIONISTA] },
  { de: [ESTADO.EN_ESPERA], a: ESTADO.EN_ATENCION, roles: [ROLES.MEDICO] },
  { de: [ESTADO.EN_ATENCION], a: ESTADO.FINALIZADA, roles: [ROLES.MEDICO] },
]);

const ok = () => ({ ok: true });
const rechazo = (mensaje) => ({ ok: false, mensaje });

// Momento programado de la cita. Fecha = 'AAAA-MM-DD', Hora = 'HH:MM' (o 'HH:MM:SS').
function inicioDeCita({ Fecha, Hora }) {
  return new Date(`${Fecha}T${String(Hora).slice(0, 5)}:00${DESFASE_MX}`);
}

// Estado con el que nace una cita segun quien la crea (UI-10).
function estadoInicial(rol) {
  if (rol === ROLES.RECEPCIONISTA) return ESTADO.CONFIRMADA;
  if (rol === ROLES.PROPIETARIO) return ESTADO.SOLICITADA;
  return null;
}

// Estados a los que ese rol puede llevar la cita (sirve para mostrar u ocultar botones).
// No revisa las condiciones de hora ni de titularidad: eso lo hace validarTransicion.
function estadosSiguientes(estadoActual, rol) {
  return REGLAS
    .filter((r) => r.de.includes(estadoActual) && r.roles.includes(rol))
    .map((r) => r.a);
}

// ahora: usar siempre la hora del servidor (new Date() en el servidor), nunca la del navegador.
// esDueno: la cita es de una mascota del propietario que actua.
// esVeterinarioAsignado: el medico que actua es el de la cita.
// motivo: obligatorio al rechazar una solicitud.
function validarTransicion({
  estadoActual, estadoNuevo, rol, cita,
  ahora = new Date(), esDueno = false, esVeterinarioAsignado = false, motivo = '',
}) {
  const regla = REGLAS.find((r) => r.de.includes(estadoActual) && r.a === estadoNuevo);
  if (!regla) return rechazo(MENSAJES.TRANSICION_INVALIDA);
  if (!regla.roles.includes(rol)) return rechazo(MENSAJES.SIN_PERMISO);
  if (rol === ROLES.PROPIETARIO && !esDueno) return rechazo(MENSAJES.SIN_PERMISO);
  if (rol === ROLES.MEDICO && !esVeterinarioAsignado) return rechazo(MENSAJES.SIN_PERMISO);

  // Rechazo de una solicitud: lleva motivo.
  if (estadoActual === ESTADO.SOLICITADA && estadoNuevo === ESTADO.CANCELADA
      && rol === ROLES.RECEPCIONISTA && !String(motivo).trim()) {
    return rechazo(MENSAJES.MOTIVO_REQUERIDO);
  }

  // El propietario solo cancela con 24 horas o mas de anticipacion.
  if (estadoNuevo === ESTADO.CANCELADA && rol === ROLES.PROPIETARIO) {
    const horasFaltantes = (inicioDeCita(cita) - ahora) / MS_POR_HORA;
    if (horasFaltantes < HORAS_MINIMAS_CANCELACION_PROPIETARIO) {
      return rechazo(MENSAJES.CANCELAR_SIN_ANTICIPACION);
    }
  }

  // "No presentada" solo despues de la hora programada, segun el reloj del servidor.
  if (estadoNuevo === ESTADO.NO_PRESENTADA && ahora < inicioDeCita(cita)) {
    return rechazo(MENSAJES.NO_PRESENTADA_ANTES);
  }

  return ok();
}

module.exports = {
  ESTADO,
  ESTADOS_ACTIVOS,
  MENSAJES,
  inicioDeCita,
  estadoInicial,
  estadosSiguientes,
  validarTransicion,
};
