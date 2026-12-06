
'use strict';

const crypto = require('crypto');
const { ejecutar } = require('../../datos/unidadDeTrabajo');

const personas = require('../../datos/repositorios/personasRepositorio');
const titularidad = require('../../datos/repositorios/titularidadRepositorio');

const credencialesServicio = require('../seguridad/credencialesServicio');
const bitacora = require('../seguridad/bitacoraServicio');

const { ROLES } = require('../../config/roles');

const DURACION_REVISION_MS = 5 * 60 * 1000;

function crearError(mensaje, status = 400) {
  const error = new Error(mensaje);
  error.status = status;
  return error;
}

function normalizarDatosPropietario(datos = {}) {
  return {
    correo: String(datos.correo || '').trim().toLowerCase(),
    telefono: String(datos.telefono || '').replace(/\D/g, ''),
    nombrecompleto: String(datos.nombrecompleto || '')
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase()
  };
}

function validarDatosRevision(datos) {
  const limpios = normalizarDatosPropietario(datos);

  if (
    !limpios.correo ||
    !limpios.telefono ||
    !limpios.nombrecompleto
  ) {
    throw crearError(
      'Se requiere correo, teléfono y nombre completo para revisar duplicados.'
    );
  }

  return limpios;
}

function crearHuella(datos) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(normalizarDatosPropietario(datos)))
    .digest('hex');
}

// Validar identificadores enteros positivos.
function validarIdentificador(valor, nombreCampo) {
  const id = Number(valor);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw crearError(`El identificador ${nombreCampo} no es válido.`);
  }

  return id;
}

// Detectar posibles propietarios duplicados y autorizar temporalmente
// el registro de los datos que fueron revisados.
async function detectarPropietariosDuplicados(datos, actor, sesion) {
  if (!actor || !actor.idUsuario) {
    throw crearError(
      'Se requiere una sesión válida para detectar duplicados.',
      401
    );
  }

  if (!sesion) {
    throw crearError(
      'No se pudo validar la sesión de revisión.',
      401
    );
  }

  const datosLimpios = validarDatosRevision(datos);

  const resultados = await personas.detectarPropietariosDuplicados(
    datosLimpios
  );

  const revision = {
    huella: crearHuella(datosLimpios),
    hayCoincidencias: resultados.length > 0,
    idsCoincidencias: resultados
      .map((resultado) => Number(resultado.idPropietario))
      .sort((a, b) => a - b),
    revisadoPor: actor.idUsuario,
    creadoEn: Date.now(),
    token: crypto.randomBytes(32).toString('hex')
  };

  sesion.revisionDuplicados = revision;

  return {
    hayCoincidencias: revision.hayCoincidencias,
    resultados,
    tokenRevision: revision.token,
    expiraEn: DURACION_REVISION_MS
  };
}

// Registrar cuenta, propietario, paciente y expediente.
async function registrarPropietarioYPaciente(datos, actor, sesion) {
  if (!actor || !actor.idUsuario) {
    throw crearError(
      'Se requiere una sesión válida para registrar al propietario.',
      401
    );
  }

  if (!sesion || !sesion.revisionDuplicados) {
    throw crearError(
      'Primero debe realizar la revisión de posibles duplicados.',
      409
    );
  }

  const revision = sesion.revisionDuplicados;
  const datosLimpios = validarDatosRevision(datos);

  if (
    typeof datos.tokenRevision !== 'string' ||
    datos.tokenRevision !== revision.token
  ) {
    throw crearError(
      'La autorización de revisión no es válida. Revise nuevamente.',
      409
    );
  }

  if (
    Date.now() - revision.creadoEn > DURACION_REVISION_MS ||
    revision.revisadoPor !== actor.idUsuario ||
    revision.huella !== crearHuella(datosLimpios)
  ) {
    delete sesion.revisionDuplicados;

    throw crearError(
      'La revisión de duplicados expiró o los datos cambiaron. Revise nuevamente.',
      409
    );
  }

  const confirmacion = datos.confirmarDuplicado === 'si';

  if (revision.hayCoincidencias && !confirmacion) {
    throw crearError(
      'Se encontraron posibles coincidencias. Confirme si desea continuar.',
      409
    );
  }

  // Consumir la autorización antes de iniciar el registro.
  delete sesion.revisionDuplicados;

  return ejecutar(async (cx) => {
    // Repetir la detección dentro de la transacción.
    const coincidenciasActuales =
      await personas.detectarPropietariosDuplicados(datosLimpios, cx);

    const idsCoincidenciasActuales = coincidenciasActuales
      .map((resultado) => Number(resultado.idPropietario))
      .sort((a, b) => a - b);

    const revisionCambio =
      JSON.stringify(idsCoincidenciasActuales) !==
      JSON.stringify(revision.idsCoincidencias);

    if (revisionCambio) {
      throw crearError(
        'Las coincidencias cambiaron desde la revisión inicial. Revise nuevamente.',
        409
      );
    }

    if (revision.hayCoincidencias && !confirmacion) {
      throw crearError(
        'Se encontraron posibles coincidencias. Confirme si desea continuar.',
        409
      );
    }

    // 1. Crear la cuenta del propietario.
    const cuenta = await credencialesServicio.crearCuentaConTemporal({
      nombreRol: ROLES.PROPIETARIO,
      correo: datos.correo,
      nombrecompleto: datos.nombrecompleto,
      actor
    }, cx);

    // 2. Registrar los datos del propietario.
    const idPropietario = await personas.crearPropietario({
      idUsuario: cuenta.idUsuario,
      telefono: datos.telefono,
      domicilio: datos.domicilio
    }, cx);

    // 3. Registrar su mascota.
    const idPaciente = await personas.crearPaciente({
      idPropietario,
      nombre: datos.nombre,
      especie: datos.especie,
      raza: datos.raza || null,
      sexo: datos.sexo || null,
      fechaNacimiento: datos.fechaNacimiento || null,
      peso: datos.peso ?? null
    }, cx);

    // 4. Crear el expediente clínico inicial.
    const idExpediente = await personas.crearExpediente(idPaciente, cx);

    return {
      idUsuario: cuenta.idUsuario,
      idPropietario,
      idPaciente,
      idExpediente,
      contrasenaTemporal: cuenta.contrasenaTemporal
    };
  });
}

// Buscar propietarios y pacientes.
async function buscarPropietariosYPacientes(filtros = {}, actor) {
  if (!actor || !actor.idUsuario) {
    throw crearError(
      'Se requiere una sesión válida para realizar la búsqueda.',
      401
    );
  }

  const filtrosLimpios = {};

  const camposPermitidos = [
    'busqueda',
    'nombrePropietario',
    'correo',
    'telefono',
    'nombrePaciente',
    'especie',
    'raza'
  ];

  for (const campo of camposPermitidos) {
    if (typeof filtros[campo] === 'string') {
      filtrosLimpios[campo] = filtros[campo].trim();
    }
  }

  const tieneFiltros = Object.values(filtrosLimpios)
    .some((valor) => valor.length > 0);

  if (!tieneFiltros) {
    return [];
  }

  return personas.buscarPropietariosYPacientes(filtrosLimpios);
}

// UI-08: cambiar la titularidad de una sola mascota.
async function cambiarTitularidad(datos, actor) {
  if (!actor || !actor.idUsuario) {
    throw crearError(
      'Se requiere una sesión válida para cambiar la titularidad.',
      401
    );
  }

  // Solo recepción y administración pueden realizar esta operación.
  const rolesAutorizados = [
    ROLES.RECEPCIONISTA,
    ROLES.ADMINISTRADOR
  ];

  if (!rolesAutorizados.includes(actor.rol)) {
    throw crearError(
      'No tiene permisos para cambiar la titularidad.',
      403
    );
  }

  const idPaciente = validarIdentificador(
    datos.idPaciente,
    'del paciente'
  );

  const idPropietarioNuevo = validarIdentificador(
    datos.idPropietarioNuevo,
    'del nuevo propietario'
  );

  return ejecutar(async (cx) => {
    // 1. Consultar y bloquear la mascota durante la transacción.
    const paciente = await titularidad.buscarPacienteParaCambio(
      idPaciente,
      cx
    );

    if (!paciente) {
      throw crearError(
        'No se encontró la mascota seleccionada.',
        404
      );
    }

    const idPropietarioAnterior = Number(paciente.idPropietario);

    // 2. Evitar transferir la mascota al mismo propietario.
    if (idPropietarioAnterior === idPropietarioNuevo) {
      throw crearError(
        'La mascota ya pertenece al propietario seleccionado.',
        409
      );
    }

    // 3. Comprobar que el nuevo propietario exista.
    const propietarioNuevo =
      await titularidad.buscarPropietarioParaCambio(
        idPropietarioNuevo,
        cx
      );

    if (!propietarioNuevo) {
      throw crearError(
        'El nuevo propietario no existe o no tiene un registro de propietario.',
        404
      );
    }

    // 4. Comprobar que su cuenta esté activa.
    if (
      propietarioNuevo.Estado !== true &&
      Number(propietarioNuevo.Estado) !== 1
    ) {
      throw crearError(
        'No se puede transferir la mascota a un propietario con cuenta inactiva.',
        409
      );
    }

    // 5. Comprobar que el registro corresponda al rol Propietario.
    if (propietarioNuevo.rol !== ROLES.PROPIETARIO) {
      throw crearError(
        'La cuenta seleccionada no tiene el rol de propietario.',
        409
      );
    }

    // 6. Actualizar únicamente el propietario de la mascota.
    const filasAfectadas = await titularidad.actualizarTitularidad(
      idPaciente,
      idPropietarioNuevo,
      cx
    );

    if (filasAfectadas !== 1) {
      throw crearError(
        'No fue posible actualizar la titularidad de la mascota.',
        409
      );
    }

    // 7. Registrar el cambio en la bitácora dentro de la transacción.
    await bitacora.registrar({
      idUsuario: actor.idUsuario,
      tipoEvento: bitacora.EVENTO.CAMBIO_TITULARIDAD,
      entidadAfectada: 'Paciente',
      descripcion:
        `Cambio de titularidad del paciente ${idPaciente}. ` +
        `Propietario anterior: ${idPropietarioAnterior}. ` +
        `Nuevo propietario: ${idPropietarioNuevo}.`
    }, cx);

    return {
      idPaciente,
      nombrePaciente: paciente.nombrePaciente,
      idPropietarioAnterior,
      nombrePropietarioAnterior: paciente.nombrePropietario,
      idPropietarioNuevo,
      nombrePropietarioNuevo: propietarioNuevo.nombrecompleto,
      mensaje: 'La titularidad de la mascota se cambió correctamente.'
    };
  });
}

module.exports = {
  registrarPropietarioYPaciente,
  buscarPropietariosYPacientes,
  detectarPropietariosDuplicados,
  cambiarTitularidad
};
