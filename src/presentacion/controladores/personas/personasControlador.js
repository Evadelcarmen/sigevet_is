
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
      resultados
    });

  } catch (error) {
    return next(error);
  }
}

// UI-08: mostrar la pantalla de cambio de titularidad.
// La busqueda va por GET: ?qPaciente=Luna&idPaciente=3&qPropietario=Hector&idPropietarioNuevo=7
async function mostrarCambioTitularidad(req, res, next) {
  try {
    const texto = (v) => (typeof v === 'string' ? v.trim().slice(0, 150) : '');
    const entero = (v) => (/^\d+$/.test(String(v || '')) ? Number(v) : null);
    const qPaciente = texto(req.query.qPaciente);
    const qPropietario = texto(req.query.qPropietario);
    const idPaciente = entero(req.query.idPaciente);
    const idPropietarioNuevo = entero(req.query.idPropietarioNuevo);
    const actor = req.session.usuario;

    const filasPacientes = qPaciente
      ? (await personasServicio.buscarPropietariosYPacientes({ nombrePaciente: qPaciente }, actor)).filter((f) => f.idPaciente)
      : [];
    const filasPropietarios = qPropietario
      ? await personasServicio.buscarPropietariosYPacientes({ nombrePropietario: qPropietario }, actor)
      : [];
    // Un propietario aparece una sola vez aunque tenga varias mascotas.
    const propietarios = [...new Map(filasPropietarios.map((f) => [f.idPropietario, f])).values()];

    return renderizar(res, next, 'personas/cambio-titularidad', {
      titulo: 'Cambio de titularidad',
      resultado: null,
      error: null,
      busqueda: {
        qPaciente, qPropietario, idPaciente, idPropietarioNuevo,
        pacientes: filasPacientes,
        propietarios,
        pacienteSel: filasPacientes.find((f) => Number(f.idPaciente) === idPaciente) || null,
        propietarioSel: propietarios.find((f) => Number(f.idPropietario) === idPropietarioNuevo) || null
      }
    });
  } catch (error) {
    return next(error);
  }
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

module.exports = {
  mostrarRegistro,
  registrar,
  mostrarBusqueda,
  buscar,
  detectarDuplicados,
  mostrarCambioTitularidad,
  cambiarTitularidad
};
