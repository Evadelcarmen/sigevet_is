

'use strict';

jest.mock('../src/datos/unidadDeTrabajo', () => ({
  ejecutar: jest.fn()
}));

jest.mock('../src/datos/repositorios/personasRepositorio', () => ({
  crearPropietario: jest.fn(),
  crearPaciente: jest.fn(),
  crearExpediente: jest.fn(),
  buscarPropietariosYPacientes: jest.fn(),
  detectarPropietariosDuplicados: jest.fn()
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

const COINCIDENCIA = {
  idPropietario: 30,
  nombrePropietario: 'Ana López',
  correo: 'propietario@correo.com',
  telefono: '9611234567'
};

const DATOS_REVISION = {
  correo: DATOS.correo,
  telefono: DATOS.telefono,
  nombrecompleto: DATOS.nombrecompleto
};

const SESION = {};

async function prepararRevision(datos = DATOS_REVISION) {
  const resultado = await servicio.detectarPropietariosDuplicados(
    datos,
    ACTOR,
    SESION
  );

  DATOS.tokenRevision = resultado.tokenRevision;

  return resultado;
}

beforeEach(() => {
  jest.clearAllMocks();

  Object.keys(SESION).forEach((campo) => {
    delete SESION[campo];
  });

  ejecutar.mockImplementation(async (trabajo) => trabajo(CX));

  credenciales.crearCuentaConTemporal.mockResolvedValue({
    idUsuario: 20,
    contrasenaTemporal: 'Temporal123'
  });

  personas.crearPropietario.mockResolvedValue(30);
  personas.crearPaciente.mockResolvedValue(40);
  personas.crearExpediente.mockResolvedValue(50);

  personas.detectarPropietariosDuplicados.mockResolvedValue([]);
});

// ======================================================
// UI-05: REGISTRO DE PROPIETARIO Y PACIENTE
// ======================================================

describe('registrarPropietarioYPaciente', () => {
  test('registra la cuenta, propietario, paciente y expediente', async () => {
    await prepararRevision();

    const resultado = await servicio.registrarPropietarioYPaciente(
      DATOS,
      ACTOR,
      SESION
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

    expect(SESION.revisionDuplicados).toBeUndefined();
  });

  test('rechaza el registro cuando no existe un actor válido', async () => {
    await expect(
      servicio.registrarPropietarioYPaciente(DATOS, null, SESION)
    ).rejects.toMatchObject({ status: 401 });

    expect(ejecutar).not.toHaveBeenCalled();
    expect(credenciales.crearCuentaConTemporal).not.toHaveBeenCalled();
  });

  test('rechaza el registro si no se revisaron duplicados', async () => {
    await expect(
      servicio.registrarPropietarioYPaciente(DATOS, ACTOR, SESION)
    ).rejects.toMatchObject({ status: 409 });

    expect(ejecutar).not.toHaveBeenCalled();
    expect(credenciales.crearCuentaConTemporal).not.toHaveBeenCalled();
  });

  test('no continúa si falla la creación de la cuenta', async () => {
    await prepararRevision();

    credenciales.crearCuentaConTemporal.mockRejectedValue(
      new Error('No se pudo crear la cuenta')
    );

    await expect(
      servicio.registrarPropietarioYPaciente(DATOS, ACTOR, SESION)
    ).rejects.toThrow('No se pudo crear la cuenta');

    expect(personas.crearPropietario).not.toHaveBeenCalled();
    expect(personas.crearPaciente).not.toHaveBeenCalled();
    expect(personas.crearExpediente).not.toHaveBeenCalled();
  });

  test('no continúa si falla el registro del paciente', async () => {
    await prepararRevision();

    personas.crearPaciente.mockRejectedValue(
      new Error('Error al registrar paciente')
    );

    await expect(
      servicio.registrarPropietarioYPaciente(DATOS, ACTOR, SESION)
    ).rejects.toThrow('Error al registrar paciente');

    expect(personas.crearExpediente).not.toHaveBeenCalled();
  });

  test('falla si no se puede crear el expediente', async () => {
    await prepararRevision();

    personas.crearExpediente.mockRejectedValue(
      new Error('Error al crear expediente')
    );

    await expect(
      servicio.registrarPropietarioYPaciente(DATOS, ACTOR, SESION)
    ).rejects.toThrow('Error al crear expediente');
  });

   test('rechaza el registro si aparecen duplicados nuevos', async () => {
    await prepararRevision();

    personas.detectarPropietariosDuplicados.mockResolvedValueOnce([
      COINCIDENCIA
    ]);

    await expect(
      servicio.registrarPropietarioYPaciente(DATOS, ACTOR, SESION)
    ).rejects.toMatchObject({ status: 409 });

    expect(credenciales.crearCuentaConTemporal).not.toHaveBeenCalled();
  });

});

// ======================================================
// UI-06: BÚSQUEDA DE PROPIETARIOS Y PACIENTES
// ======================================================
// ======================================================
// UI-06: BÚSQUEDA DE PROPIETARIOS Y PACIENTES
// ======================================================

describe('buscarPropietariosYPacientes', () => {
  test('realiza la búsqueda con los filtros permitidos', async () => {
    const resultados = [
      {
        idPropietario: 30,
        nombrePaciente: 'Max'
      }
    ];

    personas.buscarPropietariosYPacientes.mockResolvedValue(resultados);

    const filtros = {
      busqueda: ' Max ',
      nombrePropietario: ' Ana ',
      correo: ' ana@correo.com ',
      telefono: ' 9611234567 ',
      nombrePaciente: ' Max ',
      especie: ' Perro ',
      raza: ' Labrador ',
      campoNoPermitido: 'dato'
    };

    const respuesta = await servicio.buscarPropietariosYPacientes(
      filtros,
      ACTOR
    );

    expect(respuesta).toEqual(resultados);

    expect(personas.buscarPropietariosYPacientes).toHaveBeenCalledWith({
      busqueda: 'Max',
      nombrePropietario: 'Ana',
      correo: 'ana@correo.com',
      telefono: '9611234567',
      nombrePaciente: 'Max',
      especie: 'Perro',
      raza: 'Labrador'
    });
  });

  test('rechaza la búsqueda si no existe una sesión válida', async () => {
    await expect(
      servicio.buscarPropietariosYPacientes(
        { busqueda: 'Max' },
        null
      )
    ).rejects.toMatchObject({ status: 401 });

    expect(
      personas.buscarPropietariosYPacientes
    ).not.toHaveBeenCalled();
  });

  test('no realiza consultas cuando los filtros están vacíos', async () => {
    const respuesta = await servicio.buscarPropietariosYPacientes(
      {
        busqueda: '   ',
        nombrePaciente: ''
      },
      ACTOR
    );

    expect(respuesta).toEqual([]);

    expect(
      personas.buscarPropietariosYPacientes
    ).not.toHaveBeenCalled();
  });
});

// ======================================================
// UI-07: DETECCIÓN DE POSIBLES PROPIETARIOS DUPLICADOS
// ======================================================

describe('detectarPropietariosDuplicados', () => {
  test('detecta posibles duplicados por correo', async () => {
    personas.detectarPropietariosDuplicados.mockResolvedValue([
      COINCIDENCIA
    ]);

    const respuesta = await servicio.detectarPropietariosDuplicados(
      {
        correo: ' PROPIETARIO@CORREO.COM ',
        telefono: DATOS.telefono,
        nombrecompleto: DATOS.nombrecompleto
      },
      ACTOR,
      SESION
    );

    expect(respuesta.hayCoincidencias).toBe(true);
    expect(respuesta.resultados).toEqual([COINCIDENCIA]);
    expect(respuesta.tokenRevision).toBeTruthy();

    expect(personas.detectarPropietariosDuplicados).toHaveBeenCalledWith({
      correo: 'propietario@correo.com',
      telefono: '9611234567',
      nombrecompleto: 'ana lópez'
    });
  });

  test('normaliza el teléfono durante la detección', async () => {
    personas.detectarPropietariosDuplicados.mockResolvedValue([]);

    const respuesta = await servicio.detectarPropietariosDuplicados(
      {
        correo: DATOS.correo,
        telefono: ' 961-123-4567 ',
        nombrecompleto: DATOS.nombrecompleto
      },
      ACTOR,
      SESION
    );

    expect(respuesta.hayCoincidencias).toBe(false);
    expect(respuesta.resultados).toEqual([]);

    expect(personas.detectarPropietariosDuplicados).toHaveBeenCalledWith({
      correo: DATOS.correo,
      telefono: '9611234567',
      nombrecompleto: 'ana lópez'
    });
  });

  test('normaliza el nombre completo durante la detección', async () => {
    personas.detectarPropietariosDuplicados.mockResolvedValue([]);

    await servicio.detectarPropietariosDuplicados(
      {
        correo: DATOS.correo,
        telefono: DATOS.telefono,
        nombrecompleto: ' Ana   López '
      },
      ACTOR,
      SESION
    );

    expect(personas.detectarPropietariosDuplicados).toHaveBeenCalledWith({
      correo: DATOS.correo,
      telefono: DATOS.telefono,
      nombrecompleto: 'ana lópez'
    });
  });

  test('rechaza la detección si no existe una sesión válida', async () => {
    await expect(
      servicio.detectarPropietariosDuplicados(
        DATOS_REVISION,
        null,
        SESION
      )
    ).rejects.toMatchObject({ status: 401 });

    expect(
      personas.detectarPropietariosDuplicados
    ).not.toHaveBeenCalled();
  });

  test('rechaza la detección si no se proporciona una sesión de revisión', async () => {
    await expect(
      servicio.detectarPropietariosDuplicados(
        DATOS_REVISION,
        ACTOR,
        null
      )
    ).rejects.toMatchObject({ status: 401 });

    expect(
      personas.detectarPropietariosDuplicados
    ).not.toHaveBeenCalled();
  });

  test('rechaza la detección cuando faltan los datos obligatorios', async () => {
    await expect(
      servicio.detectarPropietariosDuplicados(
        {
          correo: ' ',
          telefono: ' ',
          nombrecompleto: ' '
        },
        ACTOR,
        SESION
      )
    ).rejects.toMatchObject({ status: 400 });

    expect(
      personas.detectarPropietariosDuplicados
    ).not.toHaveBeenCalled();
  });
});
