
'use strict';

jest.mock('../src/datos/repositorios/fusionExpedientesRepositorio', () => ({
  buscarExpedienteDePaciente: jest.fn(),
  obtenerHistorialDeExpediente: jest.fn()
}));

const fusionRepo = require('../src/datos/repositorios/fusionExpedientesRepositorio');
const fusionServicio = require('../src/logica/clinica/fusionExpedientesServicio');

describe('fusionExpedientesServicio', () => {
const { ROLES } = require('../src/config/roles');
const actor = { idUsuario: 1, rol: ROLES.MEDICO };

  const expedienteEjemplo = {
    idPaciente: 1,
    nombrePaciente: 'Max',
    especie: 'Perro',
    idPropietario: 2,
    idUsuario: 1,
    nombrePropietario: 'Juan Perez',
    idExpediente: 10
  };

  const consultasEjemplo = [
    {
      idConsulta: 1,
      idExpediente: 10,
      idVeterinario: 3,
      nombreVeterinario: 'Ana Lopez',
      Diagnostico: 'Revisión general',
      Tratamiento: 'Ninguno'
    }
  ];

  beforeEach(() => {
    jest.clearAllMocks();

    fusionRepo.obtenerHistorialDeExpediente.mockResolvedValue([]);
  });

  test('consulta correctamente el expediente y su historial', async () => {
    fusionRepo.buscarExpedienteDePaciente.mockResolvedValue(
      expedienteEjemplo
    );

    fusionRepo.obtenerHistorialDeExpediente.mockResolvedValue(
      consultasEjemplo
    );

    const resultado = await fusionServicio.consultarExpediente(
      {
        idPaciente: 1,
        idPropietario: 2
      },
      actor
    );

    expect(resultado).toEqual({
      ...expedienteEjemplo,
      consultas: consultasEjemplo
    });

    expect(fusionRepo.buscarExpedienteDePaciente).toHaveBeenCalledWith({
      idPaciente: 1,
      idPropietario: 2
    });

    expect(fusionRepo.obtenerHistorialDeExpediente).toHaveBeenCalledWith({
      idExpediente: 10
    });
  });

  test('rechaza la consulta cuando no existe una sesión', async () => {
    await expect(
      fusionServicio.consultarExpediente(
        {
          idPaciente: 1,
          idPropietario: 2
        },
        null
      )
    ).rejects.toMatchObject({
      status: 401
    });

    expect(fusionRepo.buscarExpedienteDePaciente).not.toHaveBeenCalled();
    expect(fusionRepo.obtenerHistorialDeExpediente).not.toHaveBeenCalled();
  });

  test('rechaza un identificador de paciente inválido', async () => {
    await expect(
      fusionServicio.consultarExpediente(
        {
          idPaciente: 0,
          idPropietario: 2
        },
        actor
      )
    ).rejects.toMatchObject({
      status: 400
    });

    expect(fusionRepo.buscarExpedienteDePaciente).not.toHaveBeenCalled();
  });

  test('rechaza un identificador de propietario inválido', async () => {
    await expect(
      fusionServicio.consultarExpediente(
        {
          idPaciente: 1,
          idPropietario: 'abc'
        },
        actor
      )
    ).rejects.toMatchObject({
      status: 400
    });

    expect(fusionRepo.buscarExpedienteDePaciente).not.toHaveBeenCalled();
  });

  test('devuelve error 404 si no encuentra al paciente', async () => {
    fusionRepo.buscarExpedienteDePaciente.mockResolvedValue(null);

    await expect(
      fusionServicio.consultarExpediente(
        {
          idPaciente: 1,
          idPropietario: 2
        },
        actor
      )
    ).rejects.toMatchObject({
      status: 404
    });

    expect(fusionRepo.obtenerHistorialDeExpediente).not.toHaveBeenCalled();
  });

  test('devuelve error 409 si el paciente no tiene expediente', async () => {
    fusionRepo.buscarExpedienteDePaciente.mockResolvedValue({
      ...expedienteEjemplo,
      idExpediente: null
    });

    await expect(
      fusionServicio.consultarExpediente(
        {
          idPaciente: 1,
          idPropietario: 2
        },
        actor
      )
    ).rejects.toMatchObject({
      status: 409
    });

    expect(fusionRepo.obtenerHistorialDeExpediente).not.toHaveBeenCalled();
  });

  test('devuelve una lista vacía cuando el expediente no tiene consultas', async () => {
    fusionRepo.buscarExpedienteDePaciente.mockResolvedValue(
      expedienteEjemplo
    );

    fusionRepo.obtenerHistorialDeExpediente.mockResolvedValue([]);

    const resultado = await fusionServicio.consultarExpediente(
      {
        idPaciente: 1,
        idPropietario: 2
      },
      actor
    );

    expect(resultado.consultas).toEqual([]);
  });

  test('no modifica el expediente ni las consultas anteriores', async () => {
    fusionRepo.buscarExpedienteDePaciente.mockResolvedValue(
      expedienteEjemplo
    );

    fusionRepo.obtenerHistorialDeExpediente.mockResolvedValue(
      consultasEjemplo
    );

    const resultado = await fusionServicio.consultarExpediente(
      {
        idPaciente: 1,
        idPropietario: 2
      },
      actor
    );

    expect(resultado).toEqual({
      ...expedienteEjemplo,
      consultas: consultasEjemplo
    });

    expect(fusionRepo.buscarExpedienteDePaciente).toHaveBeenCalledTimes(1);
    expect(fusionRepo.obtenerHistorialDeExpediente).toHaveBeenCalledTimes(1);
  });
});
