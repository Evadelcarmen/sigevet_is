'use strict';
// Se simulan solo los repositorios, la bitacora, los avisos y la unidad de trabajo.
// Las transiciones de estado y la disponibilidad son las reales.
const mockCx = { nombre: 'cx-de-la-transaccion' };

jest.mock('../src/datos/unidadDeTrabajo', () => ({
  ejecutar: jest.fn(async (trabajo) => trabajo(mockCx)),
}));

jest.mock('../src/datos/repositorios/citasRepositorio', () => ({
  buscarPorId: jest.fn(),
  crear: jest.fn(),
  cambiarEstado: jest.fn(),
  modificar: jest.fn(),
  reasignar: jest.fn(),
  listarOcupadasDelDia: jest.fn(),
  buscarTraslape: jest.fn(),
  listarRevisionesPendientes: jest.fn(),
  identidadDeUsuario: jest.fn(),
  buscarServicio: jest.fn(),
  buscarPacienteBasico: jest.fn(),
}));

jest.mock('../src/logica/seguridad/bitacoraServicio', () => ({
  registrar: jest.fn(),
}));

jest.mock('../src/logica/notificaciones/notificacionesServicio', () => ({
  TIPO: {
    CITA_CONFIRMADA: 'CITA_CONFIRMADA',
    CITA_MODIFICADA: 'CITA_MODIFICADA',
    CITA_CANCELADA: 'CITA_CANCELADA',
    CITA_RECHAZADA: 'CITA_RECHAZADA',
  },
  encolar: jest.fn(),
}));

const { ejecutar } = require('../src/datos/unidadDeTrabajo');
const citasRepo = require('../src/datos/repositorios/citasRepositorio');
const bitacora = require('../src/logica/seguridad/bitacoraServicio');
const notificaciones = require('../src/logica/notificaciones/notificacionesServicio');
const { ROLES } = require('../src/config/roles');
const { MENSAJES: MSG_TRANSICIONES } = require('../src/logica/estados/transiciones');
const { MENSAJES: MSG_DISPONIBILIDAD } = require('../src/logica/citas/disponibilidad');
const servicio = require('../src/logica/citas/citasServicio');

const { TEXTOS, EVENTO } = servicio;

// 10/12/2026 es jueves. Hora de Ciudad de Mexico (UTC-6).
const AHORA = new Date('2026-12-05T10:00:00-06:00');
const TURNOS = [{ DiaSemana: 'Jueves', HoraInicio: '08:00', HoraFin: '14:00', EstadoAusencia: 0 }];
const OPC = { turnos: TURNOS, ahora: AHORA };

const CITA = {
  idCita: 10, idPaciente: 5, idPropietario: 3, idVeterinario: 2, idServicio: 2,
  Fecha: '2026-12-10', Hora: '09:00', Motivo: 'Vacuna', Estado: 'Confirmada',
  paciente: 'Firulais', servicio: 'Consulta general', duracion: 30, medico: 'Vet Prueba',
};
const RECEP = { idUsuario: 10, rol: ROLES.RECEPCIONISTA };
const PROP = { idUsuario: 20, rol: ROLES.PROPIETARIO };
const MEDICO = { idUsuario: 30, rol: ROLES.MEDICO };
const DIRECTOR = { idUsuario: 40, rol: ROLES.DIRECTOR };

beforeEach(() => {
  jest.clearAllMocks();
  citasRepo.buscarPorId.mockResolvedValue(CITA);
  citasRepo.crear.mockResolvedValue(99);
  citasRepo.cambiarEstado.mockResolvedValue(1);
  citasRepo.modificar.mockResolvedValue(1);
  citasRepo.reasignar.mockResolvedValue(1);
  citasRepo.listarOcupadasDelDia.mockResolvedValue([]);
  citasRepo.buscarTraslape.mockResolvedValue([]);
  citasRepo.buscarServicio.mockResolvedValue({ idServicio: 2, nombre: 'Consulta general', duracion: 30, activo: true });
  citasRepo.buscarPacienteBasico.mockResolvedValue({ idPaciente: 5, idPropietario: 3, nombre: 'Firulais' });
  citasRepo.identidadDeUsuario.mockImplementation(async (idUsuario) => {
    if (idUsuario === 20) return { idPropietario: 3, idVeterinario: null };
    if (idUsuario === 30) return { idPropietario: null, idVeterinario: 2 };
    return { idPropietario: null, idVeterinario: null };
  });
  bitacora.registrar.mockResolvedValue(undefined);
  notificaciones.encolar.mockResolvedValue(undefined);
});

const fallaCon = (status, mensaje) => expect.objectContaining({ status, ...(mensaje ? { message: mensaje } : {}) });

describe('solicitarCita', () => {
  const datos = { idPaciente: 5, idServicio: 2, idVeterinario: 2, fecha: '2026-12-10', hora: '10:00', motivo: 'Vacuna' };

  test('Recepcionista crea la cita Confirmada, deja bitacora y avisa, todo en una transaccion', async () => {
    const id = await servicio.solicitarCita(datos, RECEP, undefined, OPC);
    expect(id).toBe(99);
    expect(ejecutar).toHaveBeenCalledTimes(1);
    expect(citasRepo.crear).toHaveBeenCalledWith({
      idPaciente: 5, idPropietario: 3, idVeterinario: 2, idServicio: 2,
      fecha: '2026-12-10', hora: '10:00', motivo: 'Vacuna', estado: 'Confirmada',
    }, mockCx);
    expect(bitacora.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ idUsuario: 10, tipoEvento: EVENTO.CREACION, entidadAfectada: 'Cita', descripcion: expect.stringContaining('idCita=99') }),
      mockCx);
    expect(notificaciones.encolar).toHaveBeenCalledWith(
      { idPropietario: 3, idCita: 99, tipo: 'CITA_CONFIRMADA' }, mockCx);
  });

  test('Propietario dueno: la cita nace Solicitada y no se avisa todavia', async () => {
    await servicio.solicitarCita(datos, PROP, undefined, OPC);
    expect(citasRepo.crear.mock.calls[0][0].estado).toBe('Solicitada');
    expect(notificaciones.encolar).not.toHaveBeenCalled();
  });

  test('el idPropietario sale de la mascota, no de lo que mande el formulario', async () => {
    await servicio.solicitarCita({ ...datos, idPropietario: 777 }, RECEP, undefined, OPC);
    expect(citasRepo.crear.mock.calls[0][0].idPropietario).toBe(3);
  });

  test('Propietario no puede agendar para una mascota ajena', async () => {
    citasRepo.buscarPacienteBasico.mockResolvedValue({ idPaciente: 5, idPropietario: 9, nombre: 'Ajena' });
    await expect(servicio.solicitarCita(datos, PROP, undefined, OPC)).rejects.toEqual(fallaCon(403));
    expect(citasRepo.crear).not.toHaveBeenCalled();
  });

  test('otros roles no pueden agendar', async () => {
    await expect(servicio.solicitarCita(datos, MEDICO, undefined, OPC)).rejects.toEqual(fallaCon(403));
    await expect(servicio.solicitarCita(datos, DIRECTOR, undefined, OPC)).rejects.toEqual(fallaCon(403));
    expect(ejecutar).not.toHaveBeenCalled();
  });

  test('mascota inexistente', async () => {
    citasRepo.buscarPacienteBasico.mockResolvedValue(null);
    await expect(servicio.solicitarCita(datos, RECEP, undefined, OPC)).rejects.toEqual(fallaCon(404, TEXTOS.MASCOTA_NO_EXISTE));
  });

  test('servicio inactivo o inexistente', async () => {
    citasRepo.buscarServicio.mockResolvedValue({ idServicio: 2, duracion: 30, activo: false });
    await expect(servicio.solicitarCita(datos, RECEP, undefined, OPC)).rejects.toEqual(fallaCon(400, TEXTOS.SERVICIO_NO_DISPONIBLE));
    citasRepo.buscarServicio.mockResolvedValue(null);
    await expect(servicio.solicitarCita(datos, RECEP, undefined, OPC)).rejects.toEqual(fallaCon(400, TEXTOS.SERVICIO_NO_DISPONIBLE));
  });

  test('fuera del turno del veterinario', async () => {
    await expect(servicio.solicitarCita({ ...datos, hora: '15:00' }, RECEP, undefined, OPC))
      .rejects.toEqual(fallaCon(409, MSG_DISPONIBILIDAD.SIN_TURNO));
    expect(citasRepo.crear).not.toHaveBeenCalled();
  });

  test('traslape con otra cita', async () => {
    citasRepo.listarOcupadasDelDia.mockResolvedValue([{ idCita: 7, Hora: '09:45', duracion: 30 }]);
    await expect(servicio.solicitarCita(datos, RECEP, undefined, OPC))
      .rejects.toEqual(fallaCon(409, MSG_DISPONIBILIDAD.NO_DISPONIBLE));
    expect(citasRepo.crear).not.toHaveBeenCalled();
  });

  test('doble reserva simultanea: la revision con bloqueo la detiene', async () => {
    citasRepo.buscarTraslape.mockResolvedValue([{ idCita: 8 }]);
    await expect(servicio.solicitarCita(datos, RECEP, undefined, OPC)).rejects.toEqual(fallaCon(409));
    expect(citasRepo.buscarTraslape).toHaveBeenCalledWith(expect.objectContaining({ bloquear: true }), mockCx);
    expect(citasRepo.crear).not.toHaveBeenCalled();
  });

  test('usa la duracion del servicio elegido para revisar el horario', async () => {
    citasRepo.buscarServicio.mockResolvedValue({ idServicio: 2, duracion: 90, activo: true });
    await servicio.solicitarCita({ ...datos, hora: '13:00' }, RECEP, undefined, OPC)
      .then(() => { throw new Error('debio fallar'); }, (e) => { expect(e.status).toBe(409); });
  });
});

describe('cambiarEstado', () => {
  test('Recepcion registra la llegada: guarda, bitacora y sin aviso', async () => {
    const r = await servicio.cambiarEstado(10, 'En espera', RECEP, undefined, OPC);
    expect(r).toEqual({ estadoAnterior: 'Confirmada', estadoNuevo: 'En espera' });
    expect(citasRepo.cambiarEstado).toHaveBeenCalledWith(10, 'En espera', mockCx);
    expect(bitacora.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ tipoEvento: EVENTO.MODIFICACION, descripcion: expect.stringContaining('idCita=10') }), mockCx);
    expect(notificaciones.encolar).not.toHaveBeenCalled();
  });

  test('confirmar una solicitud: revisa de nuevo el horario (sin chocar consigo misma) y avisa', async () => {
    citasRepo.buscarPorId.mockResolvedValue({ ...CITA, Estado: 'Solicitada' });
    citasRepo.listarOcupadasDelDia.mockResolvedValue([{ idCita: 10, Hora: '09:00', duracion: 30 }]);
    await servicio.cambiarEstado(10, 'Confirmada', RECEP, undefined, OPC);
    expect(citasRepo.buscarTraslape).toHaveBeenCalledWith(
      expect.objectContaining({ idCitaExcluir: 10, bloquear: true }), mockCx);
    expect(notificaciones.encolar).toHaveBeenCalledWith({ idPropietario: 3, idCita: 10, tipo: 'CITA_CONFIRMADA' }, mockCx);
  });

  test('confirmar cuando el horario ya no esta libre', async () => {
    citasRepo.buscarPorId.mockResolvedValue({ ...CITA, Estado: 'Solicitada' });
    citasRepo.listarOcupadasDelDia.mockResolvedValue([{ idCita: 55, Hora: '09:00', duracion: 30 }]);
    await expect(servicio.cambiarEstado(10, 'Confirmada', RECEP, undefined, OPC))
      .rejects.toEqual(fallaCon(409, TEXTOS.HORARIO_YA_NO_DISPONIBLE));
    expect(citasRepo.cambiarEstado).not.toHaveBeenCalled();
  });

  test('rechazar una solicitud exige motivo y avisa como rechazo', async () => {
    citasRepo.buscarPorId.mockResolvedValue({ ...CITA, Estado: 'Solicitada' });
    await expect(servicio.cambiarEstado(10, 'Cancelada', RECEP, undefined, OPC))
      .rejects.toEqual(fallaCon(400, MSG_TRANSICIONES.MOTIVO_REQUERIDO));
    await servicio.cambiarEstado(10, 'Cancelada', RECEP, undefined, { ...OPC, motivo: 'Sin turno ese dia' });
    expect(notificaciones.encolar).toHaveBeenCalledWith({ idPropietario: 3, idCita: 10, tipo: 'CITA_RECHAZADA' }, mockCx);
    expect(bitacora.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ tipoEvento: EVENTO.CANCELACION, descripcion: expect.stringContaining('Motivo: Sin turno ese dia') }), mockCx);
  });

  test('Recepcion cancela una cita confirmada: aviso de cancelacion', async () => {
    await servicio.cambiarEstado(10, 'Cancelada', RECEP, undefined, { ...OPC, motivo: 'Aviso del propietario' });
    expect(notificaciones.encolar).toHaveBeenCalledWith({ idPropietario: 3, idCita: 10, tipo: 'CITA_CANCELADA' }, mockCx);
  });

  test('Propietario dueno cancela con 24 horas o mas', async () => {
    await servicio.cambiarEstado(10, 'Cancelada', PROP, undefined, OPC);
    expect(citasRepo.cambiarEstado).toHaveBeenCalledWith(10, 'Cancelada', mockCx);
  });

  test('Propietario con menos de 24 horas: se rechaza', async () => {
    const casiYa = { turnos: TURNOS, ahora: new Date('2026-12-09T10:00:00-06:00') };
    await expect(servicio.cambiarEstado(10, 'Cancelada', PROP, undefined, casiYa))
      .rejects.toEqual(fallaCon(409, MSG_TRANSICIONES.CANCELAR_SIN_ANTICIPACION));
    expect(citasRepo.cambiarEstado).not.toHaveBeenCalled();
  });

  test('Propietario no puede cancelar la cita de otro', async () => {
    citasRepo.buscarPorId.mockResolvedValue({ ...CITA, idPropietario: 9 });
    await expect(servicio.cambiarEstado(10, 'Cancelada', PROP, undefined, OPC)).rejects.toEqual(fallaCon(403));
  });

  test('marcar No presentada solo despues de la hora', async () => {
    await expect(servicio.cambiarEstado(10, 'No presentada', RECEP, undefined, OPC))
      .rejects.toEqual(fallaCon(409, MSG_TRANSICIONES.NO_PRESENTADA_ANTES));
    await servicio.cambiarEstado(10, 'No presentada', RECEP, undefined,
      { turnos: TURNOS, ahora: new Date('2026-12-10T10:00:00-06:00') });
    expect(citasRepo.cambiarEstado).toHaveBeenCalledWith(10, 'No presentada', mockCx);
  });

  test('el medico asignado inicia la atencion dentro de la transaccion de E (cx externa)', async () => {
    citasRepo.buscarPorId.mockResolvedValue({ ...CITA, Estado: 'En espera' });
    const cxDeE = { nombre: 'cx-de-E' };
    await servicio.cambiarEstado(10, 'En atención', MEDICO, cxDeE, OPC);
    expect(ejecutar).not.toHaveBeenCalled();
    expect(citasRepo.cambiarEstado).toHaveBeenCalledWith(10, 'En atención', cxDeE);
    expect(bitacora.registrar).toHaveBeenCalledWith(expect.any(Object), cxDeE);
    expect(notificaciones.encolar).not.toHaveBeenCalled();
  });

  test('otro medico no puede cambiar la cita', async () => {
    citasRepo.buscarPorId.mockResolvedValue({ ...CITA, Estado: 'En espera', idVeterinario: 8 });
    await expect(servicio.cambiarEstado(10, 'En atención', MEDICO, undefined, OPC)).rejects.toEqual(fallaCon(403));
  });

  test('cita inexistente', async () => {
    citasRepo.buscarPorId.mockResolvedValue(null);
    await expect(servicio.cambiarEstado(99, 'En espera', RECEP, undefined, OPC)).rejects.toEqual(fallaCon(404, TEXTOS.CITA_NO_EXISTE));
  });

  test('cambio de estado que no existe en el patron Estado', async () => {
    await expect(servicio.cambiarEstado(10, 'Finalizada', RECEP, undefined, OPC))
      .rejects.toEqual(fallaCon(409, MSG_TRANSICIONES.TRANSICION_INVALIDA));
  });

  test('si falla un paso, la transaccion se aborta (el error sube hasta ejecutar)', async () => {
    notificaciones.encolar.mockRejectedValue(new Error('cola caida'));
    citasRepo.buscarPorId.mockResolvedValue({ ...CITA, Estado: 'Solicitada' });
    await expect(servicio.cambiarEstado(10, 'Confirmada', RECEP, undefined, OPC)).rejects.toThrow('cola caida');
  });
});

describe('modificar', () => {
  test('Recepcion reprograma: valida sin chocar consigo misma, guarda, deja bitacora y avisa', async () => {
    citasRepo.listarOcupadasDelDia.mockResolvedValue([{ idCita: 10, Hora: '09:00', duracion: 30 }]);
    await servicio.modificar(10, { fecha: '2026-12-10', hora: '09:15' }, RECEP, undefined, OPC);
    expect(citasRepo.modificar).toHaveBeenCalledWith(
      10, { fecha: '2026-12-10', hora: '09:15', idServicio: 2, motivo: 'Vacuna' }, mockCx);
    expect(citasRepo.reasignar).not.toHaveBeenCalled();
    expect(bitacora.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ tipoEvento: EVENTO.MODIFICACION, descripcion: expect.stringContaining('09:00 a 2026-12-10 09:15') }), mockCx);
    expect(notificaciones.encolar).toHaveBeenCalledWith({ idPropietario: 3, idCita: 10, tipo: 'CITA_MODIFICADA' }, mockCx);
  });

  test('Recepcion tambien puede cambiar el veterinario al reprogramar', async () => {
    await servicio.modificar(10, { idVeterinario: '5' }, RECEP, undefined, OPC);
    expect(citasRepo.reasignar).toHaveBeenCalledWith(10, 5, mockCx);
    expect(citasRepo.listarOcupadasDelDia).toHaveBeenCalledWith(5, '2026-12-10', mockCx);
  });

  test('el Propietario no puede cambiar el veterinario', async () => {
    await servicio.modificar(10, { hora: '10:00', idVeterinario: 5 }, PROP, undefined, OPC);
    expect(citasRepo.reasignar).not.toHaveBeenCalled();
    expect(citasRepo.listarOcupadasDelDia).toHaveBeenCalledWith(2, '2026-12-10', mockCx);
  });

  test('el Propietario puede reprogramar aunque falten menos de 24 horas (la regla es solo para cancelar)', async () => {
    const casiYa = { turnos: TURNOS, ahora: new Date('2026-12-09T20:00:00-06:00') };
    await servicio.modificar(10, { hora: '10:00' }, PROP, undefined, casiYa);
    expect(citasRepo.modificar).toHaveBeenCalled();
  });

  test('el Propietario no modifica citas ajenas', async () => {
    citasRepo.buscarPorId.mockResolvedValue({ ...CITA, idPropietario: 9 });
    await expect(servicio.modificar(10, { hora: '10:00' }, PROP, undefined, OPC)).rejects.toEqual(fallaCon(403));
    expect(citasRepo.modificar).not.toHaveBeenCalled();
  });

  test('solo citas Solicitada o Confirmada', async () => {
    citasRepo.buscarPorId.mockResolvedValue({ ...CITA, Estado: 'Finalizada' });
    await expect(servicio.modificar(10, { hora: '10:00' }, RECEP, undefined, OPC))
      .rejects.toEqual(fallaCon(409, 'No es posible modificar una cita en estado Finalizada.'));
  });

  test('nuevo horario ocupado o fuera de turno', async () => {
    citasRepo.listarOcupadasDelDia.mockResolvedValue([{ idCita: 77, Hora: '10:00', duracion: 30 }]);
    await expect(servicio.modificar(10, { hora: '10:15' }, RECEP, undefined, OPC))
      .rejects.toEqual(fallaCon(409, TEXTOS.NUEVO_HORARIO_NO_DISPONIBLE));
    await expect(servicio.modificar(10, { hora: '16:00' }, RECEP, undefined, OPC))
      .rejects.toEqual(fallaCon(409, TEXTOS.NUEVO_HORARIO_NO_DISPONIBLE));
    expect(citasRepo.modificar).not.toHaveBeenCalled();
  });

  test('si cambia el servicio usa su duracion; si esta inactivo, se rechaza', async () => {
    citasRepo.buscarServicio.mockResolvedValue({ idServicio: 4, duracion: 60, activo: true });
    await servicio.modificar(10, { idServicio: 4 }, RECEP, undefined, OPC);
    expect(citasRepo.buscarServicio).toHaveBeenCalledWith(4, mockCx);
    expect(citasRepo.modificar).toHaveBeenCalledWith(10, expect.objectContaining({ idServicio: 4 }), mockCx);

    citasRepo.buscarServicio.mockResolvedValue({ idServicio: 4, duracion: 60, activo: false });
    await expect(servicio.modificar(10, { idServicio: 4 }, RECEP, undefined, OPC)).rejects.toEqual(fallaCon(400));
  });

  test('otros roles no pueden modificar', async () => {
    await expect(servicio.modificar(10, { hora: '10:00' }, MEDICO, undefined, OPC)).rejects.toEqual(fallaCon(403));
  });
});

describe('reasignar', () => {
  test('Recepcion reasigna conservando fecha y hora, con bitacora de origen y destino', async () => {
    await servicio.reasignar(10, 5, RECEP, undefined, OPC);
    expect(citasRepo.listarOcupadasDelDia).toHaveBeenCalledWith(5, '2026-12-10', mockCx);
    expect(citasRepo.reasignar).toHaveBeenCalledWith(10, 5, mockCx);
    expect(bitacora.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        tipoEvento: EVENTO.REASIGNACION,
        descripcion: expect.stringMatching(/idVeterinario=2.*idVeterinario=5/),
      }), mockCx);
    expect(notificaciones.encolar).toHaveBeenCalledWith({ idPropietario: 3, idCita: 10, tipo: 'CITA_MODIFICADA' }, mockCx);
  });

  test('solo Recepcion', async () => {
    await expect(servicio.reasignar(10, 5, PROP, undefined, OPC)).rejects.toEqual(fallaCon(403));
    await expect(servicio.reasignar(10, 5, MEDICO, undefined, OPC)).rejects.toEqual(fallaCon(403));
  });

  test('solo citas futuras', async () => {
    const despues = { turnos: TURNOS, ahora: new Date('2026-12-10T09:30:00-06:00') };
    await expect(servicio.reasignar(10, 5, RECEP, undefined, despues))
      .rejects.toEqual(fallaCon(409, TEXTOS.REASIGNAR_SOLO_FUTURAS));
  });

  test('solo citas Solicitada o Confirmada', async () => {
    citasRepo.buscarPorId.mockResolvedValue({ ...CITA, Estado: 'En espera' });
    await expect(servicio.reasignar(10, 5, RECEP, undefined, OPC)).rejects.toEqual(fallaCon(409));
  });

  test('el veterinario destino debe ser otro', async () => {
    await expect(servicio.reasignar(10, 2, RECEP, undefined, OPC)).rejects.toEqual(fallaCon(400, TEXTOS.MISMO_VETERINARIO));
  });

  test('el destino sin turno o con otra cita en ese horario', async () => {
    await expect(servicio.reasignar(10, 5, RECEP, undefined, { ...OPC, turnos: [] }))
      .rejects.toEqual(fallaCon(409, TEXTOS.MEDICO_DESTINO_SIN_DISPONIBILIDAD));
    citasRepo.listarOcupadasDelDia.mockResolvedValue([{ idCita: 66, Hora: '09:00', duracion: 30 }]);
    await expect(servicio.reasignar(10, 5, RECEP, undefined, OPC))
      .rejects.toEqual(fallaCon(409, TEXTOS.MEDICO_DESTINO_SIN_DISPONIBILIDAD));
    expect(citasRepo.reasignar).not.toHaveBeenCalled();
  });

  test('varias citas: una sola transaccion y todas pasan al nuevo veterinario', async () => {
    const n = await servicio.reasignarVarias([10, 11], 5, RECEP, undefined, OPC);
    expect(n).toBe(2);
    expect(ejecutar).toHaveBeenCalledTimes(1);
    expect(citasRepo.reasignar).toHaveBeenCalledTimes(2);
  });

  test('varias citas: si una falla, el error sube y la transaccion se aborta', async () => {
    citasRepo.buscarPorId.mockResolvedValueOnce(CITA).mockResolvedValueOnce({ ...CITA, idCita: 11, Estado: 'Cancelada' });
    await expect(servicio.reasignarVarias([10, 11], 5, RECEP, undefined, OPC)).rejects.toEqual(fallaCon(409));
  });

  test('varias citas: sin seleccion', async () => {
    await expect(servicio.reasignarVarias([], 5, RECEP, undefined, OPC)).rejects.toEqual(fallaCon(400, TEXTOS.SIN_CITAS));
  });
});

describe('listarRevisiones', () => {
  const filas = [
    { idConsulta: 1, idVeterinario: 2, FechaSugeridaRevision: '2026-12-20', idPaciente: 1, paciente: 'Max', idPropietario: 3, propietario: 'Carlos' },
    { idConsulta: 2, idVeterinario: 2, FechaSugeridaRevision: '2026-11-01', idPaciente: 2, paciente: 'Luna', idPropietario: 4, propietario: 'Ana' },
  ];
  beforeEach(() => citasRepo.listarRevisionesPendientes.mockResolvedValue(filas));

  test('Recepcion ve proximas y vencidas, con la fecha de hoy de Mexico', async () => {
    const lista = await servicio.listarRevisiones(RECEP, undefined, { ahora: AHORA });
    expect(citasRepo.listarRevisionesPendientes).toHaveBeenCalledWith({ hasta: '2027-01-04' }, undefined);
    expect(lista).toEqual([
      { idPaciente: 1, idPropietario: 3, paciente: 'Max', propietario: 'Carlos', fechaSugerida: '2026-12-20', vencida: false },
      { idPaciente: 2, idPropietario: 4, paciente: 'Luna', propietario: 'Ana', fechaSugerida: '2026-11-01', vencida: true },
    ]);
  });

  test('solo devuelve datos operativos: nada clinico', async () => {
    const [primera] = await servicio.listarRevisiones(RECEP, undefined, { ahora: AHORA });
    expect(Object.keys(primera).sort()).toEqual(['fechaSugerida', 'idPaciente', 'idPropietario', 'paciente', 'propietario', 'vencida']);
  });

  test('filtra por vencidas o proximas', async () => {
    const vencidas = await servicio.listarRevisiones(RECEP, undefined, { ahora: AHORA, estado: 'vencida' });
    expect(vencidas.map((r) => r.paciente)).toEqual(['Luna']);
    const proximas = await servicio.listarRevisiones(RECEP, undefined, { ahora: AHORA, estado: 'proxima' });
    expect(proximas.map((r) => r.paciente)).toEqual(['Max']);
  });

  test('"vencida" usa la fecha de Mexico: a las 8 pm del 20/12 todavia no vence esa revision', async () => {
    const noche = new Date('2026-12-20T20:00:00-06:00'); // ya es 21/12 en UTC
    const lista = await servicio.listarRevisiones(RECEP, undefined, { ahora: noche });
    expect(lista[0].vencida).toBe(false);
  });

  test('acepta una fecha limite propia', async () => {
    await servicio.listarRevisiones(RECEP, undefined, { ahora: AHORA, hasta: '2026-12-31' });
    expect(citasRepo.listarRevisionesPendientes).toHaveBeenCalledWith({ hasta: '2026-12-31' }, undefined);
  });

  test('solo Recepcion', async () => {
    await expect(servicio.listarRevisiones(PROP)).rejects.toEqual(fallaCon(403));
    await expect(servicio.listarRevisiones(MEDICO)).rejects.toEqual(fallaCon(403));
    expect(citasRepo.listarRevisionesPendientes).not.toHaveBeenCalled();
  });
});