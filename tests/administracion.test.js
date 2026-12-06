'use strict';

jest.mock('../src/datos/repositorios/administracionRepositorio', () => ({
  listarCuentas: jest.fn().mockResolvedValue([]),
  cambiarEstadoCuenta: jest.fn().mockResolvedValue(1),
  crearVeterinario: jest.fn().mockResolvedValue(9),
  listarVeterinarios: jest.fn().mockResolvedValue([]),
  listarTurnos: jest.fn().mockResolvedValue([]),
  crearTurno: jest.fn().mockResolvedValue(12),
  actualizarTurno: jest.fn().mockResolvedValue(1),
  marcarAusencia: jest.fn().mockResolvedValue(1),
  contarCitasActivasPorVeterinario: jest.fn().mockResolvedValue([]),
  listarCategorias: jest.fn().mockResolvedValue([]),
  listarServicios: jest.fn().mockResolvedValue([]),
  crearServicio: jest.fn().mockResolvedValue(20),
  actualizarServicio: jest.fn().mockResolvedValue(1),
  estadoServicio: jest.fn().mockResolvedValue(1),
  listarVacunas: jest.fn().mockResolvedValue([]),
  crearVacuna: jest.fn().mockResolvedValue(30),
  actualizarVacuna: jest.fn().mockResolvedValue(1),
}));
jest.mock('../src/datos/unidadDeTrabajo', () => ({ ejecutar: jest.fn(async trabajo => trabajo({ transaccion: true })) }));
jest.mock('../src/logica/seguridad/bitacoraServicio', () => ({ registrar: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../src/logica/seguridad/credencialesServicio', () => ({
  crearCuentaConTemporal: jest.fn().mockResolvedValue({ idUsuario: 7, contrasenaTemporal: 'Temporal123' }),
}));

const repo = require('../src/datos/repositorios/administracionRepositorio');
const bitacora = require('../src/logica/seguridad/bitacoraServicio');
const credenciales = require('../src/logica/seguridad/credencialesServicio');
const servicio = require('../src/logica/administracion/administracionServicio');
const { ROLES } = require('../src/config/roles');
const actor = { idUsuario: 1, nombre: 'Administración' };

beforeEach(() => jest.clearAllMocks());

test('crea una cuenta de médico y su registro veterinario en la misma operación', async () => {
  const resultado = await servicio.crearCuenta({
    nombrecompleto: 'Dra. Prueba', correo: 'VET@correo.com', nombreRol: ROLES.MEDICO,
    cedula: 'CED-123', telefono: '9610000000',
  }, actor);
  expect(resultado.idUsuario).toBe(7);
  expect(credenciales.crearCuentaConTemporal).toHaveBeenCalledWith(expect.objectContaining({
    correo: 'VET@correo.com', nombreRol: ROLES.MEDICO,
  }), expect.any(Object));
  expect(repo.crearVeterinario).toHaveBeenCalledWith({ idUsuario: 7, cedula: 'CED-123', telefono: '9610000000' }, expect.any(Object));
});

test('rechaza un turno cuya hora final no es posterior a la inicial', async () => {
  await expect(servicio.guardarTurno({
    idVeterinario: '2', DiaSemana: 'Lunes', HoraInicio: '14:00', HoraFin: '13:00',
  }, actor)).rejects.toThrow('La hora final debe ser posterior');
  expect(repo.crearTurno).not.toHaveBeenCalled();
});

test('guarda un turno válido y registra el evento de auditoría', async () => {
  const id = await servicio.guardarTurno({
    idVeterinario: '2', DiaSemana: 'Lunes', HoraInicio: '09:00', HoraFin: '14:00',
  }, actor);
  expect(id).toBe(12);
  expect(bitacora.registrar).toHaveBeenCalledWith(expect.objectContaining({
    entidadAfectada: 'Turno_del_Veterinario', tipoEvento: 'TURNO_CREADO',
  }), expect.any(Object));
});

test('exige categoría y duración positiva para crear servicios', async () => {
  await expect(servicio.guardarServicio({ Nombre: 'Consulta', idCategoria: '', DuracionEstimada: '30' }, actor))
    .rejects.toThrow('categoría y duración');
  expect(repo.crearServicio).not.toHaveBeenCalled();
});

test('registra o retira una ausencia usando el campo existente del turno', async () => {
  await servicio.ausencia(12, true, actor);
  expect(repo.marcarAusencia).toHaveBeenCalledWith(12, true, expect.any(Object));
  expect(bitacora.registrar).toHaveBeenCalledWith(expect.objectContaining({ tipoEvento: 'AUSENCIA_ACTUALIZADA' }), expect.any(Object));
});

test('exige nombre y especie para el catálogo de vacunas', async () => {
  await expect(servicio.guardarVacuna({ Nombre: 'Rabia' }, actor)).rejects.toThrow('Nombre y especie');
  expect(repo.crearVacuna).not.toHaveBeenCalled();
});
