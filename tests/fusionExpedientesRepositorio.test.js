
'use strict';

jest.mock('../src/datos/conexion', () => ({
  pool: {
    query: jest.fn()
  }
}));

const { pool } = require('../src/datos/conexion');
const fusionRepo = require('../src/datos/repositorios/fusionExpedientesRepositorio');

describe('fusionExpedientesRepositorio', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('busca el expediente del paciente y propietario indicados', async () => {
    const expediente = {
      idPaciente: 1,
      nombrePaciente: 'Max',
      especie: 'Perro',
      idPropietario: 2,
      idUsuario: 3,
      nombrePropietario: 'Juan Perez',
      idExpediente: 10
    };

    pool.query.mockResolvedValue([[expediente]]);

    const resultado = await fusionRepo.buscarExpedienteDePaciente({
      idPaciente: 1,
      idPropietario: 2
    });

    expect(resultado).toEqual(expediente);
    expect(pool.query).toHaveBeenCalledTimes(1);
    expect(pool.query.mock.calls[0][1]).toEqual({
      idPaciente: 1,
      idPropietario: 2
    });
  });

  test('devuelve null cuando el paciente no pertenece al propietario indicado', async () => {
    pool.query.mockResolvedValue([[]]);

    const resultado = await fusionRepo.buscarExpedienteDePaciente({
      idPaciente: 1,
      idPropietario: 99
    });

    expect(resultado).toBeNull();
  });

  test('conserva la consulta SQL parametrizada', async () => {
    pool.query.mockResolvedValue([[]]);

    await fusionRepo.buscarExpedienteDePaciente({
      idPaciente: 1,
      idPropietario: 2
    });

    const sql = pool.query.mock.calls[0][0];

    expect(sql).toContain(':idPaciente');
    expect(sql).toContain(':idPropietario');
    expect(sql).toContain('LEFT JOIN Expediente_Clinico');
    expect(sql).toContain('LIMIT 1');
  });

  test('permite utilizar una conexion externa dentro de una transaccion', async () => {
    const cx = {
      query: jest.fn().mockResolvedValue([[]])
    };

    await fusionRepo.buscarExpedienteDePaciente(
      {
        idPaciente: 1,
        idPropietario: 2
      },
      cx
    );

    expect(cx.query).toHaveBeenCalledTimes(1);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('devuelve el error si falla la consulta', async () => {
    pool.query.mockRejectedValue(new Error('Error de base de datos'));

    await expect(
      fusionRepo.buscarExpedienteDePaciente({
        idPaciente: 1,
        idPropietario: 2
      })
    ).rejects.toThrow('Error de base de datos');
  });
});
