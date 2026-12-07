'use strict';
// UI-24 / RF-41 / RNF-06: validacion del rango y contenido del reporte.
jest.mock('../src/datos/repositorios/reporteRepositorio', () => ({
  citasPorEstado: jest.fn().mockResolvedValue([{ Estado: 'Cancelada', total: 2 }]),
  consultasAtendidas: jest.fn().mockResolvedValue([{ total: 9 }]),
  serviciosRealizados: jest.fn().mockResolvedValue([{ Nombre: 'Vacunación', cantidad: 4 }]),
  cargaPorVeterinario: jest.fn().mockResolvedValue([{ veterinario: 'Dr. Pérez', total: 3 }]),
}));
const repo = require('../src/datos/repositorios/reporteRepositorio');
const { validarRango, generarReporte } = require('../src/logica/reportes/reportesServicio');

describe('validarRango', () => {
  test('acepta un rango valido, incluso de un solo dia', () => {
    expect(() => validarRango('2026-01-01', '2026-01-31')).not.toThrow();
    expect(() => validarRango('2026-05-05', '2026-05-05')).not.toThrow();
  });
  test('rechaza fechas con formato incorrecto', () => {
    for (const [d, h] of [['01/01/2026', '2026-01-31'], ['2026-1-1', '2026-01-31'], ['', ''], ['abc', 'def'], ['2026-13-45', '2026-12-01']]) {
      expect(() => validarRango(d, h)).toThrow(/AAAA-MM-DD/);
    }
  });
  test('rechaza fecha inicial posterior a la final', () => {
    expect(() => validarRango('2026-02-01', '2026-01-01')).toThrow(/posterior/);
  });
  test('maximo 12 meses', () => {
    expect(() => validarRango('2025-01-01', '2026-01-01')).not.toThrow();
    expect(() => validarRango('2024-01-01', '2026-01-01')).toThrow(/12 meses/);
  });
  test('los errores llevan status 400', () => {
    try { validarRango('x', 'y'); } catch (e) { expect(e.status).toBe(400); return; }
    throw new Error('debia lanzar error');
  });
});

describe('generarReporte', () => {
  test('incluye consultas, servicios, citas por estado y carga por veterinario', async () => {
    const r = await generarReporte('2026-01-01', '2026-01-31');
    expect(r.citasPorEstado).toEqual([{ Estado: 'Cancelada', total: 2 }]);
    expect(r.consultasAtendidas).toEqual([{ total: 9 }]);
    expect(r.serviciosRealizados[0].Nombre).toBe('Vacunación');
    expect(r.cargaPorVeterinario[0].veterinario).toBe('Dr. Pérez');
    expect(repo.citasPorEstado).toHaveBeenCalledWith('2026-01-01', '2026-01-31');
  });
  test('con un rango invalido no consulta la base', async () => {
    await expect(generarReporte('2026-02-01', '2026-01-01')).rejects.toThrow();
    expect(repo.citasPorEstado).not.toHaveBeenCalled();
  });
});
