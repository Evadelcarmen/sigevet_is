
'use strict';

const personasServicio = require('../../../logica/personas/personasServicio');
const { renderizar } = require('../../middleware/vistas');

// Mostrar el formulario de registro.
function mostrarRegistro(req, res, next) {
  return renderizar(res, next, 'personas/registro', {
    titulo: 'Registro de propietario y paciente'
  });
}

// Procesar el registro del propietario y su mascota.
async function registrar(req, res, next) {
  try {
    const resultado = await personasServicio.registrarPropietarioYPaciente(
      req.body,
      req.session.usuario,
      req.session
    );

    res.set('Cache-Control', 'no-store');

    return renderizar(res, next, 'personas/registro-exitoso', {
      titulo: 'Registro completado',
      resultado
    });
  } catch (error) {
    if (error.status === 409) {
      return renderizar(res, next, 'personas/registro', {
        titulo: 'Registro de propietario y paciente',
        error: error.message
      }, 409);
    }

    return next(error);
  }
}

// Detectar posibles propietarios duplicados antes del registro.
async function detectarDuplicados(req, res, next) {
  try {
    const resultado = await personasServicio.detectarPropietariosDuplicados(
      req.body,
      req.session.usuario,
      req.session
    );

    res.set('Cache-Control', 'no-store');

    return res.status(200).json(resultado);
  } catch (error) {
    if (error.status === 400 || error.status === 401) {
      return res.status(error.status).json({
        error: error.message
      });
    }

    return next(error);
  }
}

// Mostrar la pantalla de búsqueda.
function mostrarBusqueda(req, res, next) {
  return renderizar(res, next, 'personas/busqueda', {
    titulo: 'Búsqueda de propietario y paciente',
    filtros: {},
    resultados: null
  });
}

// Procesar la búsqueda de propietarios y pacientes.
async function buscar(req, res, next) {
  try {
    const resultados = await personasServicio.buscarPropietariosYPacientes(
      req.query,
      req.session.usuario
    );

    return renderizar(res, next, 'personas/busqueda', {
      titulo: 'Búsqueda de propietario y paciente',
      filtros: req.query,
      resultados,
      aviso: typeof req.query.aviso === 'string' ? req.query.aviso.slice(0, 200) : null
    });
  } catch (error) {
    return next(error);
  }
}

// UI-08: mostrar la pantalla de cambio de titularidad.
function mostrarCambioTitularidad(req, res, next) {
  return renderizar(res, next, 'personas/cambio-titularidad', {
    titulo: 'Cambio de titularidad',
    resultado: null,
    error: null
  });
}

// UI-08: procesar el cambio de titularidad de una mascota.
async function cambiarTitularidad(req, res, next) {
  try {
    const resultado = await personasServicio.cambiarTitularidad(
      req.body,
      req.session.usuario
    );

    res.set('Cache-Control', 'no-store');

    return renderizar(res, next, 'personas/cambio-titularidad', {
      titulo: 'Cambio de titularidad',
      resultado,
      error: null
    });
  } catch (error) {
    if ([400, 403, 404, 409].includes(error.status)) {
      return renderizar(res, next, 'personas/cambio-titularidad', {
        titulo: 'Cambio de titularidad',
        resultado: null,
        error: error.message
      }, error.status);
    }

    return next(error);
  }
}

// UI-07: mostrar formulario de edición.
async function mostrarEdicion(req, res, next) {
  try {
    const resultado = await personasServicio.obtenerDatosEdicion(
      req.params.idPaciente,
      req.session.usuario
    );

    res.set('Cache-Control', 'no-store');

    return renderizar(res, next, 'personas/edicion', {
      titulo: 'Actualización de propietario y paciente',
      idPaciente: resultado.idPaciente,
      datos: resultado.datos,
      resultado: null,
      error: null
    });
  } catch (error) {
    if ([400, 401, 403, 404].includes(error.status)) {
      return renderizar(res, next, 'parciales/error', {
        titulo: 'No fue posible abrir la edición',
        mensaje: error.message
      }, error.status);
    }

    return next(error);
  }
}

// UI-07: procesar actualización.
async function actualizarDatos(req, res, next) {
  try {
    const resultado = await personasServicio.actualizarDatosPersonas(
      req.params.idPaciente,
      req.body,
      req.session.usuario
    );

    // Despues de guardar se vuelve a la busqueda, que muestra los datos ya actualizados.
    const nombre = String((req.body && req.body.nombrecompleto) || '').trim().slice(0, 100);
    const mensaje = (resultado && resultado.mensaje)
      || 'Datos actualizados correctamente; el cambio quedó registrado en la bitácora.';

    return res.redirect(
      `/personas/busqueda/resultados?busqueda=${encodeURIComponent(nombre)}&aviso=${encodeURIComponent(mensaje)}`
    );
  } catch (error) {
    if ([400, 401, 403, 404, 409].includes(error.status)) {
      return renderizar(res, next, 'personas/edicion', {
        titulo: 'Actualización de propietario y paciente',
        idPaciente: req.params.idPaciente,
        datos: req.body,
        resultado: null,
        error: error.message
      }, error.status);
    }

    return next(error);
  }
}

// UI-08: buscar pacientes y propietarios para la transferencia.
async function buscarDatosTitularidad(req, res, next) {
  try {
    const resultados = await personasServicio.buscarPropietariosYPacientes(
      { busqueda: req.query.busqueda || '' },
      req.session.usuario
    );

    return res.status(200).json(resultados);
  } catch (error) {
    if ([400, 401, 403].includes(error.status)) {
      return res.status(error.status).json({
        error: error.message
      });
    }

    return next(error);
  }
}

module.exports = {
  mostrarRegistro,
  registrar,
  mostrarBusqueda,
  buscar,
  detectarDuplicados,
  mostrarCambioTitularidad,
  cambiarTitularidad,
  buscarDatosTitularidad,
  mostrarEdicion,
  actualizarDatos
};
