'use strict';
const { ROLES } = require('../src/config/roles');
const {
  ESTADO, ESTADOS_ACTIVOS, MENSAJES, estadoInicial, estadosSiguientes, validarTransicion,
} = require('../src/logica/estados/transiciones');

// Cita del 10/12/2026 a las 09:00 (hora de Ciudad de Mexico, UTC-6).
const cita = { Fecha: '2026-12-10', Hora: '09:00' };
const en = (texto) => new Date(`${texto}-06:00`);

function intentar(datos) {
  return validarTransicion({ cita, ahora: en('2026-12-09T08:00:00'), ...datos });
}

describe('Estados de la cita', () => {
  test('son exactamente los 7 estados de la base de datos', () => {
    expect(Object.values(ESTADO)).toEqual([
      'Solicitada', 'Confirmada', 'En espera', 'En atención', 'Finalizada', 'Cancelada', 'No presentada',
    ]);
    expect(ESTADOS_ACTIVOS).toEqual(['Solicitada', 'Confirmada']);
  });

  test('estado inicial: Recepcionista confirma y Propietario solicita', () => {
    expect(estadoInicial(ROLES.RECEPCIONISTA)).toBe(ESTADO.CONFIRMADA);
    expect(estadoInicial(ROLES.PROPIETARIO)).toBe(ESTADO.SOLICITADA);
    expect(estadoInicial(ROLES.MEDICO)).toBeNull();
  });
});

describe('Confirmar y rechazar solicitudes', () => {
  test('Recepcionista confirma una solicitud', () => {
    expect(intentar({ estadoActual: ESTADO.SOLICITADA, estadoNuevo: ESTADO.CONFIRMADA, rol: ROLES.RECEPCIONISTA }).ok).toBe(true);
  });

  test('Propietario no puede confirmar', () => {
    const r = intentar({ estadoActual: ESTADO.SOLICITADA, estadoNuevo: ESTADO.CONFIRMADA, rol: ROLES.PROPIETARIO, esDueno: true });
    expect(r).toEqual({ ok: false, mensaje: MENSAJES.SIN_PERMISO });
  });

  test('rechazar una solicitud exige motivo', () => {
    const base = { estadoActual: ESTADO.SOLICITADA, estadoNuevo: ESTADO.CANCELADA, rol: ROLES.RECEPCIONISTA };
    expect(intentar({ ...base, motivo: '   ' })).toEqual({ ok: false, mensaje: MENSAJES.MOTIVO_REQUERIDO });
    expect(intentar({ ...base, motivo: 'Sin turno ese día' }).ok).toBe(true);
  });
});

describe('Cancelar', () => {
  test('Recepcionista cancela sin restriccion de anticipacion', () => {
    const r = validarTransicion({
      estadoActual: ESTADO.CONFIRMADA, estadoNuevo: ESTADO.CANCELADA, rol: ROLES.RECEPCIONISTA,
      cita, ahora: en('2026-12-10T08:30:00'), motivo: 'Aviso del propietario',
    });
    expect(r.ok).toBe(true);
  });

  test('Propietario cancela con mas de 24 horas', () => {
    const r = validarTransicion({
      estadoActual: ESTADO.CONFIRMADA, estadoNuevo: ESTADO.CANCELADA, rol: ROLES.PROPIETARIO,
      cita, ahora: en('2026-12-09T08:00:00'), esDueno: true,
    });
    expect(r.ok).toBe(true);
  });

  test('Propietario cancela con exactamente 24 horas (permitido)', () => {
    const r = validarTransicion({
      estadoActual: ESTADO.SOLICITADA, estadoNuevo: ESTADO.CANCELADA, rol: ROLES.PROPIETARIO,
      cita, ahora: en('2026-12-09T09:00:00'), esDueno: true,
    });
    expect(r.ok).toBe(true);
  });

  test('Propietario con menos de 24 horas: se rechaza', () => {
    const r = validarTransicion({
      estadoActual: ESTADO.CONFIRMADA, estadoNuevo: ESTADO.CANCELADA, rol: ROLES.PROPIETARIO,
      cita, ahora: en('2026-12-09T09:01:00'), esDueno: true,
    });
    expect(r).toEqual({ ok: false, mensaje: MENSAJES.CANCELAR_SIN_ANTICIPACION });
  });

  test('Propietario no puede cancelar citas ajenas', () => {
    const r = validarTransicion({
      estadoActual: ESTADO.CONFIRMADA, estadoNuevo: ESTADO.CANCELADA, rol: ROLES.PROPIETARIO,
      cita, ahora: en('2026-12-01T08:00:00'), esDueno: false,
    });
    expect(r).toEqual({ ok: false, mensaje: MENSAJES.SIN_PERMISO });
  });
});

describe('Llegada e inasistencia', () => {
  test('Recepcionista registra la llegada: Confirmada a En espera', () => {
    expect(intentar({ estadoActual: ESTADO.CONFIRMADA, estadoNuevo: ESTADO.EN_ESPERA, rol: ROLES.RECEPCIONISTA }).ok).toBe(true);
  });

  test('No presentada antes de la hora programada: se rechaza', () => {
    const r = validarTransicion({
      estadoActual: ESTADO.CONFIRMADA, estadoNuevo: ESTADO.NO_PRESENTADA, rol: ROLES.RECEPCIONISTA,
      cita, ahora: en('2026-12-10T08:59:00'),
    });
    expect(r).toEqual({ ok: false, mensaje: MENSAJES.NO_PRESENTADA_ANTES });
  });

  test('No presentada despues de la hora programada: se permite', () => {
    const r = validarTransicion({
      estadoActual: ESTADO.CONFIRMADA, estadoNuevo: ESTADO.NO_PRESENTADA, rol: ROLES.RECEPCIONISTA,
      cita, ahora: en('2026-12-10T09:15:00'),
    });
    expect(r.ok).toBe(true);
  });

  test('solo se marca No presentada desde Confirmada', () => {
    const r = validarTransicion({
      estadoActual: ESTADO.SOLICITADA, estadoNuevo: ESTADO.NO_PRESENTADA, rol: ROLES.RECEPCIONISTA,
      cita, ahora: en('2026-12-10T10:00:00'),
    });
    expect(r).toEqual({ ok: false, mensaje: MENSAJES.TRANSICION_INVALIDA });
  });
});

describe('Atencion medica', () => {
  test('el medico asignado inicia la consulta y la finaliza', () => {
    const inicia = intentar({ estadoActual: ESTADO.EN_ESPERA, estadoNuevo: ESTADO.EN_ATENCION, rol: ROLES.MEDICO, esVeterinarioAsignado: true });
    const termina = intentar({ estadoActual: ESTADO.EN_ATENCION, estadoNuevo: ESTADO.FINALIZADA, rol: ROLES.MEDICO, esVeterinarioAsignado: true });
    expect(inicia.ok).toBe(true);
    expect(termina.ok).toBe(true);
  });

  test('otro medico no puede iniciar la consulta', () => {
    const r = intentar({ estadoActual: ESTADO.EN_ESPERA, estadoNuevo: ESTADO.EN_ATENCION, rol: ROLES.MEDICO, esVeterinarioAsignado: false });
    expect(r).toEqual({ ok: false, mensaje: MENSAJES.SIN_PERMISO });
  });

  test('Recepcion no inicia ni finaliza consultas', () => {
    expect(intentar({ estadoActual: ESTADO.EN_ESPERA, estadoNuevo: ESTADO.EN_ATENCION, rol: ROLES.RECEPCIONISTA }).ok).toBe(false);
    expect(intentar({ estadoActual: ESTADO.EN_ATENCION, estadoNuevo: ESTADO.FINALIZADA, rol: ROLES.RECEPCIONISTA }).ok).toBe(false);
  });
});

describe('Cambios no validos', () => {
  test('los estados finales no cambian', () => {
    [ESTADO.FINALIZADA, ESTADO.CANCELADA, ESTADO.NO_PRESENTADA].forEach((estadoActual) => {
      Object.values(ESTADO).forEach((estadoNuevo) => {
        const r = intentar({ estadoActual, estadoNuevo, rol: ROLES.RECEPCIONISTA, motivo: 'x' });
        expect(r.ok).toBe(false);
      });
    });
  });

  test('no se pueden saltar estados', () => {
    const r = intentar({ estadoActual: ESTADO.SOLICITADA, estadoNuevo: ESTADO.EN_ESPERA, rol: ROLES.RECEPCIONISTA });
    expect(r).toEqual({ ok: false, mensaje: MENSAJES.TRANSICION_INVALIDA });
  });

  test('el rol Director no cambia estados de citas', () => {
    const r = intentar({ estadoActual: ESTADO.SOLICITADA, estadoNuevo: ESTADO.CONFIRMADA, rol: ROLES.DIRECTOR });
    expect(r.ok).toBe(false);
  });
});

describe('estadosSiguientes', () => {
  test('Recepcion desde Confirmada', () => {
    expect(estadosSiguientes(ESTADO.CONFIRMADA, ROLES.RECEPCIONISTA))
      .toEqual([ESTADO.CANCELADA, ESTADO.EN_ESPERA, ESTADO.NO_PRESENTADA]);
  });

  test('Propietario solo puede cancelar', () => {
    expect(estadosSiguientes(ESTADO.SOLICITADA, ROLES.PROPIETARIO)).toEqual([ESTADO.CANCELADA]);
    expect(estadosSiguientes(ESTADO.EN_ESPERA, ROLES.PROPIETARIO)).toEqual([]);
  });
});
