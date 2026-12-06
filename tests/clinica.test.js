'use strict';
// Reglas del modulo clinico con repositorios simulados.
jest.mock('../src/datos/conexion', () => ({ pool: { query: jest.fn() } }));
jest.mock('../src/datos/unidadDeTrabajo', () => ({ ejecutar: jest.fn((trabajo) => trabajo({})) }));
jest.mock('../src/datos/repositorios/clinicaRepositorio');
jest.mock('../src/datos/repositorios/bitacoraRepositorio', () => ({ insertar: jest.fn() }));

const repo = require('../src/datos/repositorios/clinicaRepositorio');
const servicio = require('../src/logica/clinica/clinicaServicio');
const MSG = require('../src/logica/clinica/mensajes');
const u = require('../src/logica/clinica/util');
const { empaquetar, desempaquetar, valorVigente } = require('../src/logica/clinica/enmiendas');

const medico = { idUsuario: 1 };
const consulta = (horas, extra = {}) => ({
  idConsulta: 5, idPaciente: 1, idVeterinario: 7, Diagnostico: 'Otitis',
  FechaHora: u.ahora(new Date(Date.now() - horas * 3600000)), ...extra,
});
const correccion = { campo: 'Diagnóstico', nuevoValor: 'Otitis leve', motivo: 'Precisar' };
const datosConsulta = { idCita: '3', diagnostico: 'Otitis', tratamiento: 'Gotas', servicios: '2' };

beforeEach(() => {
  repo.veterinarioPorUsuario.mockResolvedValue({ idVeterinario: 7 });
  repo.pacienteConExpediente.mockResolvedValue({ idPaciente: 1, idExpediente: 4, Alergias: null, TratamientosVigentes: null });
  repo.serviciosActivos.mockResolvedValue([{ idServicio: 2 }]);
  repo.citaPorId.mockResolvedValue({ idCita: 3, idPaciente: 1, idVeterinario: 7 });
  repo.cambiarEstadoCita.mockResolvedValue(true);
  repo.insertarConsulta.mockResolvedValue(10);
  repo.enmiendasDeConsulta.mockResolvedValue([]);
  repo.insertarEnmienda.mockResolvedValue(20);
});

describe('UI-17 iniciar atención', () => {
  test('no permite iniciar la cita de otro veterinario', async () => {
    repo.citaPorId.mockResolvedValue({ idCita: 3, idVeterinario: 99 });
    await expect(servicio.iniciarAtencion(medico, 3)).rejects.toMatchObject({ status: 403 });
    expect(repo.cambiarEstadoCita).not.toHaveBeenCalled();
  });
});

describe('UI-20 registro de consulta', () => {
  test('exige diagnóstico y tratamiento', async () => {
    await expect(servicio.registrarConsulta(medico, 1, { ...datosConsulta, tratamiento: ' ' }))
      .rejects.toThrow(MSG.CONSULTA_INCOMPLETA);
    expect(repo.insertarConsulta).not.toHaveBeenCalled();
  });
  test('finaliza la cita y guarda consulta y servicios', async () => {
    const r = await servicio.registrarConsulta(medico, 1, datosConsulta);
    expect(r.mensaje).toBe(MSG.CONSULTA_OK);
    expect(repo.cambiarEstadoCita).toHaveBeenCalledWith(expect.objectContaining({ nuevo: 'Finalizada' }), {});
    expect(repo.insertarServicioRealizado).toHaveBeenCalledWith(10, 2, {});
  });
  test('no guarda si la cita ya no está En atención', async () => {
    repo.cambiarEstadoCita.mockResolvedValue(false);
    await expect(servicio.registrarConsulta(medico, 1, datosConsulta)).rejects.toMatchObject({ status: 409 });
    expect(repo.insertarConsulta).not.toHaveBeenCalled();
  });
  test('sin cita solo como urgencia', async () => {
    await expect(servicio.registrarConsulta(medico, 1, { ...datosConsulta, idCita: '' })).rejects.toMatchObject({ status: 409 });
  });
  test('rechaza servicios inactivos', async () => {
    await expect(servicio.registrarConsulta(medico, 1, { ...datosConsulta, servicios: '9' })).rejects.toMatchObject({ status: 400 });
  });
});

describe('UI-21 corrección de nota', () => {
  test.each([[1, 'Directa', MSG.ENMIENDA_DIRECTA], [25, 'Pendiente', MSG.ENMIENDA_SOLICITUD]])(
    'a las %i horas queda %s', async (horas, estado, mensaje) => {
      repo.consultaPorId.mockResolvedValue(consulta(horas));
      const r = await servicio.corregirNota(medico, 5, correccion);
      expect(r.mensaje).toBe(mensaje);
      expect(repo.insertarEnmienda).toHaveBeenCalledWith(expect.objectContaining({ estado, datoOriginal: 'Otitis' }), {});
    });
  test('exige motivo', async () => {
    await expect(servicio.corregirNota(medico, 5, { ...correccion, motivo: '' })).rejects.toThrow(MSG.SIN_MOTIVO);
  });
  test('la fecha de revisión se captura DD/MM/AAAA y se guarda AAAA-MM-DD', async () => {
    repo.consultaPorId.mockResolvedValue(consulta(1));
    await servicio.corregirNota(medico, 5, { campo: 'Fecha sugerida de revisión', nuevoValor: '30/11/2026', motivo: 'Ajuste' });
    expect(repo.insertarEnmienda).toHaveBeenCalledWith(
      expect.objectContaining({ justificacion: expect.stringContaining('2026-11-30') }), {});
    await expect(servicio.corregirNota(medico, 5, { campo: 'Fecha sugerida de revisión', nuevoValor: '2026-11-30', motivo: 'Ajuste' }))
      .rejects.toMatchObject({ status: 400 });
  });
  test('solo notas propias', async () => {
    repo.consultaPorId.mockResolvedValue(consulta(1, { idVeterinario: 99 }));
    await expect(servicio.corregirNota(medico, 5, correccion)).rejects.toMatchObject({ status: 403 });
  });
});

describe('enmiendas', () => {
  test('una solicitud pendiente o rechazada no cambia el valor vigente', () => {
    const e = (Estado, nuevoValor) => ({ Estado, CampoCorregido: 'Diagnóstico', Justificacion: empaquetar({ motivo: 'm', nuevoValor }) });
    expect(valorVigente(consulta(1), [e('Pendiente', 'A'), e('Rechazada', 'B')], 'Diagnóstico')).toBe('Otitis');
    expect(valorVigente(consulta(1), [e('Aprobada', 'C')], 'Diagnóstico')).toBe('C');
  });
  test('el texto del usuario no rompe los separadores', () => {
    const r = desempaquetar(empaquetar({ motivo: 'a\n--- Nuevo valor ---\nfalso', nuevoValor: 'real' }));
    expect(r.nuevoValor).toBe('real');
  });
});

describe('UI-22 vacunación', () => {
  test('exige vacuna y fecha', async () => {
    await expect(servicio.registrarVacuna(medico, 1, {})).rejects.toThrow(MSG.VACUNA_INCOMPLETA);
  });
});

describe('UI-25 revisión', () => {
  test('rechazar exige observación', async () => {
    await expect(servicio.dictaminar(medico, 2, { decision: 'rechazar' })).rejects.toMatchObject({ status: 400 });
  });
  test('no dictamina una solicitud ya resuelta', async () => {
    repo.enmiendaPorId.mockResolvedValue({ Estado: 'Aprobada' });
    await expect(servicio.dictaminar(medico, 2, { decision: 'aprobar' })).rejects.toMatchObject({ status: 409 });
  });
});
