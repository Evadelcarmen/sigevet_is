
'use strict';

jest.mock('../src/datos/repositorios/fusionExpedientesRepositorio', () => ({
  buscarExpedienteDePaciente: jest.fn()
}));

const fusionRepo = require('../src/datos/repositorios/fusionExpedientesRepositorio');
const fusionServicio = require('../src/logica/clinica/fusionExpedientesServicio');

describe('fusionExpedientesServicio', () => {
  const actor = { idUsuario: 1 };

  const expedienteEjemplo = {
    idPaciente: 1,
    nombrePaciente: 'Max',
    especie: 'Perro',
    idPropietario: 2,
    idUsuario: 1,
    nombrePropietario: 'Juan Perez',
    idExpediente: 10
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('consulta correctamente el expediente del paciente', async () => {
    fusionRepo.buscarExpedienteDePaciente.mockResolvedValue(
      expedienteEjemplo
    );

    const resultado = await fusionServicio.consultarExpediente(
      {
        idPaciente: 1,
        idPropietario: 2
      },
      actor
    );

    expect(resultado).toEqual(expedienteEjemplo);
    expect(fusionRepo.buscarExpedienteDePaciente).toHaveBeenCalledWith({
      idPaciente: 1,
      idPropietario: 2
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
  });

  test('no modifica el expediente ni las consultas anteriores', async () => {
    fusionRepo.buscarExpedienteDePaciente.mockResolvedValue(
      expedienteEjemplo
    );

    await fusionServicio.consultarExpediente(
      {
        idPaciente: 1,
        idPropietario: 2
      },
      actor
    );

    expect(fusionRepo.buscarExpedienteDePaciente).toHaveBeenCalledTimes(1);
  });
});
