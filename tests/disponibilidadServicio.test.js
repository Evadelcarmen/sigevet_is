'use strict';
jest.mock('../src/datos/repositorios/citasRepositorio', () => ({ listarOcupadasDelDia: jest.fn() }));
jest.mock('../src/datos/repositorios/administracionRepositorio', () => ({ listarTurnos: jest.fn() }));

const citasRepo = require('../src/datos/repositorios/citasRepositorio');
const adminRepo = require('../src/datos/repositorios/administracionRepositorio');
const { disponibilidad, validarHorarioCita } = require('../src/logica/citas/disponibilidadServicio');
const { MENSAJES } = require('../src/logica/citas/disponibilidad');

const turnos = [{ DiaSemana: 'jueves', HoraInicio: '09:00:00', HoraFin: '10:30:00', EstadoAusencia: 0 }];
const ahora = new Date('2026-12-01T08:00:00-06:00');

beforeEach(() => {
  citasRepo.listarOcupadasDelDia.mockReset();
  adminRepo.listarTurnos.mockReset();
});

describe('disponibilidad', () => {
  test('combina turnos y citas ocupadas', async () => {
    citasRepo.listarOcupadasDelDia.mockResolvedValue([{ idCita: 7, Hora: '09:30', duracion: 30 }]);
    const huecos = await disponibilidad(3, '2026-12-10', 30, { turnos, ahora });
    expect(huecos).toEqual(['09:00', '10:00']);
    expect(citasRepo.listarOcupadasDelDia).toHaveBeenCalledWith(3, '2026-12-10', undefined);
  });

  test('pasa la conexion de la transaccion al repositorio', async () => {
    citasRepo.listarOcupadasDelDia.mockResolvedValue([]);
    const cx = { transaccion: true };
    await disponibilidad(3, '2026-12-10', 30, { turnos, cx, ahora });
    expect(citasRepo.listarOcupadasDelDia).toHaveBeenCalledWith(3, '2026-12-10', cx);
  });

  test('sin turnos inyectados los lee de B y solo usa los del veterinario', async () => {
    citasRepo.listarOcupadasDelDia.mockResolvedValue([]);
    adminRepo.listarTurnos.mockResolvedValue([
      { idVeterinario: 3, DiaSemana: 'Jueves', HoraInicio: '09:00:00', HoraFin: '10:30:00', EstadoAusencia: 0 },
      { idVeterinario: 9, DiaSemana: 'Jueves', HoraInicio: '14:00:00', HoraFin: '16:00:00', EstadoAusencia: 0 },
    ]);
    const huecos = await disponibilidad(3, '2026-12-10', 30, { ahora });
    expect(huecos).toContain('09:00');
    expect(huecos).not.toContain('14:00');
    expect(adminRepo.listarTurnos).toHaveBeenCalledWith(undefined);
  });

  test('un turno con ausencia no genera huecos', async () => {
    citasRepo.listarOcupadasDelDia.mockResolvedValue([]);
    adminRepo.listarTurnos.mockResolvedValue([
      { idVeterinario: 3, DiaSemana: 'Jueves', HoraInicio: '09:00:00', HoraFin: '10:30:00', EstadoAusencia: 1 },
    ]);
    const huecos = await disponibilidad(3, '2026-12-10', 30, { ahora });
    expect(huecos).toEqual([]);
  });
});

describe('validarHorarioCita', () => {
  test('rechaza el traslape con otra cita', async () => {
    citasRepo.listarOcupadasDelDia.mockResolvedValue([{ idCita: 7, Hora: '09:00', duracion: 30 }]);
    const r = await validarHorarioCita({ idVeterinario: 3, fecha: '2026-12-10', hora: '09:15', duracion: 30, turnos, ahora });
    expect(r).toEqual({ ok: false, mensaje: MENSAJES.NO_DISPONIBLE });
  });

  test('al modificar, la cita no choca consigo misma', async () => {
    citasRepo.listarOcupadasDelDia.mockResolvedValue([{ idCita: 7, Hora: '09:00', duracion: 30 }]);
    const r = await validarHorarioCita({ idVeterinario: 3, fecha: '2026-12-10', hora: '09:15', duracion: 30, idCitaExcluir: 7, turnos, ahora });
    expect(r).toEqual({ ok: true });
  });
});