'use strict';
const {
  MENSAJES, indiceDia, diaDeSemana, calcularHuecos, validarHorario,
} = require('../src/logica/citas/disponibilidad');

// 10/12/2026 es jueves. Hora de Ciudad de Mexico (UTC-6).
const FECHA = '2026-12-10';
const en = (texto) => new Date(`${texto}-06:00`);
const ANTES = en('2026-12-01T08:00:00');
const turno = (extra = {}) => ({ DiaSemana: 'Jueves', HoraInicio: '09:00:00', HoraFin: '11:00:00', EstadoAusencia: 0, ...extra });

describe('Nombre del dia de la semana (tolerante)', () => {
  test.each([
    ['Lunes', 1], ['LUNES', 1], ['  lunes ', 1], ['Miércoles', 3], ['miercoles', 3], ['MIÉRCOLES', 3],
    ['Mié', 3], ['mie', 3], ['Sábado', 6], ['sabado', 6], ['sab.', 6], ['Domingo', 0], ['mar', 2], ['Jue', 4], ['vie', 5],
  ])('"%s" es el dia %i', (texto, esperado) => {
    expect(indiceDia(texto)).toBe(esperado);
  });

  test.each([[''], [null], [undefined], ['xyz'], ['ma'], ['mi'], ['lunesx']])('"%s" no se reconoce', (texto) => {
    expect(indiceDia(texto)).toBe(-1);
  });

  test('dia de la semana de una fecha', () => {
    expect(diaDeSemana('2026-12-10')).toBe(4);
    expect(diaDeSemana('2026-12-06')).toBe(0);
    expect(diaDeSemana('10/12/2026')).toBe(-1);
  });
});

describe('calcularHuecos', () => {
  const base = { fecha: FECHA, duracion: 30, ahora: ANTES, paso: 30 };

  test('turno libre: ofrece todas las horas', () => {
    expect(calcularHuecos({ ...base, turnos: [turno()] })).toEqual(['09:00', '09:30', '10:00', '10:30']);
  });

  test('una cita ocupada quita su bloque', () => {
    const huecos = calcularHuecos({ ...base, turnos: [turno()], citasOcupadas: [{ idCita: 1, Hora: '09:30', duracion: 30 }] });
    expect(huecos).toEqual(['09:00', '10:00', '10:30']);
  });

  test('con pasos de 15 minutos respeta los traslapes parciales', () => {
    const huecos = calcularHuecos({
      turnos: [turno()], fecha: FECHA, duracion: 30, ahora: ANTES,
      citasOcupadas: [{ idCita: 1, Hora: '09:15', duracion: 30 }],
    });
    expect(huecos).toEqual(['09:45', '10:00', '10:15', '10:30']);
  });

  test('no ofrece horas que terminan despues del turno', () => {
    expect(calcularHuecos({ ...base, turnos: [turno()], duracion: 90 })).toEqual(['09:00', '09:30']);
    expect(calcularHuecos({ ...base, turnos: [turno()], duracion: 150 })).toEqual([]);
  });

  test('un descanso (dos turnos el mismo dia) no ofrece horas intermedias', () => {
    const turnos = [turno({ HoraInicio: '09:00', HoraFin: '10:00' }), turno({ HoraInicio: '11:00', HoraFin: '12:00' })];
    expect(calcularHuecos({ ...base, turnos })).toEqual(['09:00', '09:30', '11:00', '11:30']);
  });

  test('turno en ausencia no ofrece horas (acepta 1, true y "1")', () => {
    [1, true, '1'].forEach((valor) => {
      expect(calcularHuecos({ ...base, turnos: [turno({ EstadoAusencia: valor })] })).toEqual([]);
    });
    expect(calcularHuecos({ ...base, turnos: [turno({ EstadoAusencia: '0' })] }).length).toBe(4);
  });

  test('turno de otro dia no cuenta', () => {
    expect(calcularHuecos({ ...base, turnos: [turno({ DiaSemana: 'Viernes' })] })).toEqual([]);
  });

  test('el dia se reconoce aunque lleve acento o mayusculas', () => {
    expect(calcularHuecos({ ...base, turnos: [turno({ DiaSemana: 'JUEVES' })] }).length).toBe(4);
  });

  test('fecha pasada: sin horas', () => {
    expect(calcularHuecos({ ...base, turnos: [turno()], ahora: en('2026-12-11T08:00:00') })).toEqual([]);
  });

  test('si es hoy, solo ofrece horas posteriores a la actual', () => {
    const huecos = calcularHuecos({
      turnos: [turno()], fecha: FECHA, duracion: 30, ahora: en('2026-12-10T09:20:00'),
    });
    expect(huecos).toEqual(['09:30', '09:45', '10:00', '10:15', '10:30']);
  });

  test('duracion invalida: sin horas', () => {
    expect(calcularHuecos({ ...base, turnos: [turno()], duracion: 0 })).toEqual([]);
    expect(calcularHuecos({ ...base, turnos: [turno()], duracion: undefined })).toEqual([]);
  });

  test('sin turnos: sin horas', () => {
    expect(calcularHuecos({ ...base, turnos: [] })).toEqual([]);
    expect(calcularHuecos({ ...base, turnos: undefined })).toEqual([]);
  });
});

describe('validarHorario', () => {
  const base = { turnos: [turno()], fecha: FECHA, duracion: 30, ahora: ANTES };
  const ocupada = [{ idCita: 1, Hora: '09:30', duracion: 30 }];

  test('hora libre dentro del turno', () => {
    expect(validarHorario({ ...base, hora: '09:00' })).toEqual({ ok: true });
    expect(validarHorario({ ...base, hora: '10:30' })).toEqual({ ok: true });
  });

  test('fuera del turno', () => {
    expect(validarHorario({ ...base, hora: '08:30' })).toEqual({ ok: false, mensaje: MENSAJES.SIN_TURNO });
    expect(validarHorario({ ...base, hora: '10:45' })).toEqual({ ok: false, mensaje: MENSAJES.SIN_TURNO });
  });

  test('sin turno ese dia o con ausencia', () => {
    expect(validarHorario({ ...base, hora: '09:00', turnos: [turno({ DiaSemana: 'Lunes' })] }).mensaje).toBe(MENSAJES.SIN_TURNO);
    expect(validarHorario({ ...base, hora: '09:00', turnos: [turno({ EstadoAusencia: 1 })] }).mensaje).toBe(MENSAJES.SIN_TURNO);
  });

  test('traslape con otra cita', () => {
    expect(validarHorario({ ...base, hora: '09:15', citasOcupadas: ocupada })).toEqual({ ok: false, mensaje: MENSAJES.NO_DISPONIBLE });
    expect(validarHorario({ ...base, hora: '09:30', citasOcupadas: ocupada }).ok).toBe(false);
  });

  test('una cita que empieza justo cuando termina otra no se traslapa', () => {
    expect(validarHorario({ ...base, hora: '10:00', citasOcupadas: ocupada }).ok).toBe(true);
    expect(validarHorario({ ...base, hora: '09:00', citasOcupadas: ocupada }).ok).toBe(true);
  });

  test('hora que ya paso', () => {
    const r = validarHorario({ ...base, hora: '09:00', ahora: en('2026-12-10T09:30:00') });
    expect(r).toEqual({ ok: false, mensaje: MENSAJES.NO_DISPONIBLE });
  });
});
