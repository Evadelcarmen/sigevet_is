
'use strict';

jest.mock('../src/datos/unidadDeTrabajo', () => ({
  ejecutar: jest.fn()
}));

jest.mock('../src/datos/repositorios/personasRepositorio', () => ({
  crearPropietario: jest.fn(),
  crearPaciente: jest.fn(),
  crearExpediente: jest.fn()
}));

jest.mock('../src/logica/seguridad/credencialesServicio', () => ({
  crearCuentaConTemporal: jest.fn()
}));

const { ejecutar } = require('../src/datos/unidadDeTrabajo');
const personas = require('../src/datos/repositorios/personasRepositorio');
const credenciales = require('../src/logica/seguridad/credencialesServicio');
const servicio = require('../src/logica/personas/personasServicio');
const { ROLES } = require('../src/config/roles');

const ACTOR = { idUsuario: 1, nombre: 'Recepcionista' };

const DATOS = {
  correo: 'propietario@correo.com',
  nombrecompleto: 'Ana López',
  telefono: '9611234567',
  domicilio: 'Tuxtla Gutiérrez',
  nombre: 'Max',
  especie: 'Perro',
  raza: 'Labrador',
  sexo: 'Macho',
  fechaNacimiento: null,
  peso: 12
};

const CX = { conexion: true };

beforeEach(() => {
  jest.clearAllMocks();

  ejecutar.mockImplementation(async (trabajo) => trabajo(CX));

  credenciales.crearCuentaConTemporal.mockResolvedValue({
    idUsuario: 20,
    contrasenaTemporal: 'Temporal123'
  });

  personas.crearPropietario.mockResolvedValue(30);
  personas.crearPaciente.mockResolvedValue(40);
  personas.crearExpediente.mockResolvedValue(50);
});

describe('registrarPropietarioYPaciente', () => {
  test('registra la cuenta, propietario, paciente y expediente', async () => {
    const resultado = await servicio.registrarPropietarioYPaciente(
      DATOS,
      ACTOR
    );

    expect(resultado).toEqual({
      idUsuario: 20,
      idPropietario: 30,
      idPaciente: 40,
      idExpediente: 50,
      contrasenaTemporal: 'Temporal123'
    });

    expect(credenciales.crearCuentaConTemporal).toHaveBeenCalledWith(
      expect.objectContaining({
        nombreRol: ROLES.PROPIETARIO,
        correo: DATOS.correo,
        nombrecompleto: DATOS.nombrecompleto,
        actor: ACTOR
      }),
      CX
    );

    expect(personas.crearPropietario).toHaveBeenCalledWith({
      idUsuario: 20,
      telefono: DATOS.telefono,
      domicilio: DATOS.domicilio
    }, CX);

    expect(personas.crearPaciente).toHaveBeenCalledWith(
      expect.objectContaining({
        idPropietario: 30,
        nombre: DATOS.nombre,
        especie: DATOS.especie
      }),
      CX
    );

    expect(personas.crearExpediente).toHaveBeenCalledWith(40, CX);
  });

  test('rechaza el registro cuando no existe un actor válido', async () => {
    await expect(
      servicio.registrarPropietarioYPaciente(DATOS, null)
    ).rejects.toMatchObject({ status: 401 });

    expect(ejecutar).not.toHaveBeenCalled();
    expect(credenciales.crearCuentaConTemporal).not.toHaveBeenCalled();
  });

  test('no continúa si falla la creación de la cuenta', async () => {
    credenciales.crearCuentaConTemporal.mockRejectedValue(
      new Error('No se pudo crear la cuenta')
    );

    await expect(
      servicio.registrarPropietarioYPaciente(DATOS, ACTOR)
    ).rejects.toThrow('No se pudo crear la cuenta');

    expect(personas.crearPropietario).not.toHaveBeenCalled();
    expect(personas.crearPaciente).not.toHaveBeenCalled();
    expect(personas.crearExpediente).not.toHaveBeenCalled();
  });

  test('no continúa si falla el registro del paciente', async () => {
    personas.crearPaciente.mockRejectedValue(
      new Error('Error al registrar paciente')
    );

    await expect(
      servicio.registrarPropietarioYPaciente(DATOS, ACTOR)
    ).rejects.toThrow('Error al registrar paciente');

    expect(personas.crearExpediente).not.toHaveBeenCalled();
  });

  test('falla si no se puede crear el expediente', async () => {
    personas.crearExpediente.mockRejectedValue(
      new Error('Error al crear expediente')
    );

    await expect(
      servicio.registrarPropietarioYPaciente(DATOS, ACTOR)
    ).rejects.toThrow('Error al crear expediente');
  });
});
