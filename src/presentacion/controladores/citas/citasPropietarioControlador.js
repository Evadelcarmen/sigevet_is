
'use strict';

const citasServicio = require('../../../logica/citas/citasPropietarioServicio');
const { renderizar } = require('../../middleware/vistas');

// Mostrar las citas del propietario.
async function mostrarMisCitas(req, res, next) {
  try {
    const citas = await citasServicio.obtenerMisCitas(req.session.usuario);

    res.set('Cache-Control', 'no-store');

    const AVISOS = {
      reprogramada: 'Cita reprogramada y notificación enviada al propietario',
      cancelada: 'Cita cancelada y horario liberado'
    };

    return renderizar(res, next, 'citas/mis-citas', {
      titulo: 'Mis citas',
      aviso: AVISOS[req.query.ok] || null,
      citas,
      usuario: req.session.usuario
    });
  } catch (error) {
    return next(error);
  }
}

// Consultar horarios disponibles.
async function consultarHorarios(req, res, next) {
  try {
    const horarios = await citasServicio.obtenerHorariosDisponibles(
      req.session.usuario,
      req.query
    );

    return res.json({ horarios });
  } catch (error) {
    if ([400, 403, 404].includes(error.status)) {
      return res.status(error.status).json({
        error: error.message
      });
    }

    return next(error);
  }
}

// Mostrar formulario de solicitud.
async function mostrarSolicitud(req, res, next) {
  try {
    const datos = await citasServicio.obtenerDatosSolicitud(
      req.session.usuario
    );

    res.set('Cache-Control', 'no-store');

    return renderizar(res, next, 'citas/solicitar', {
      titulo: 'Solicitar cita',
      ...datos,
      usuario: req.session.usuario,
      cita: null,
      error: null
    });
  } catch (error) {
    return next(error);
  }
}

// Registrar solicitud.
async function solicitar(req, res, next) {
  try {
    const resultado = await citasServicio.solicitarCita(
      req.session.usuario,
      req.body
    );

    return res.redirect('/citas/mis-citas');
  } catch (error) {
    if ([400, 403, 404, 409].includes(error.status)) {
      try {
        const datos = await citasServicio.obtenerDatosSolicitud(
          req.session.usuario
        );

        return renderizar(res, next, 'citas/solicitar', {
          titulo: 'Solicitar cita',
          ...datos,
          usuario: req.session.usuario,
          cita: null,
          error: error.message
        }, error.status);
      } catch (errorInterno) {
        return next(errorInterno);
      }
    }

    return next(error);
  }
}

// Mostrar formulario para modificar una cita.
async function mostrarModificacion(req, res, next) {
  try {
    const datos = await citasServicio.obtenerDatosModificacion(
      req.session.usuario,
      req.params.idCita
    );

    res.set('Cache-Control', 'no-store');

    return renderizar(res, next, 'citas/modificar', {
      titulo: 'MODIFICACION Y CANCELACION DE CITA',
      ...datos,
      usuario: req.session.usuario,
      cita: datos.cita,
      error: null
    });
  } catch (error) {
    if ([400, 403, 404].includes(error.status)) {
      return renderizar(res, next, 'parciales/error', {
        titulo: 'No fue posible abrir la cita',
        mensaje: error.message
      }, error.status);
    }

    return next(error);
  }
}

// Guardar modificación.
async function modificar(req, res, next) {
  try {
    await citasServicio.modificarCita(
      req.session.usuario,
      req.params.idCita,
      req.body
    );

    return res.redirect('/citas/mis-citas?ok=reprogramada');
  } catch (error) {
    if ([400, 403, 404, 409].includes(error.status)) {
      // Se vuelve a mostrar la misma pantalla con el aviso en rojo.
      try {
        const datos = await citasServicio.obtenerDatosModificacion(
          req.session.usuario,
          req.params.idCita
        );

        return renderizar(res, next, 'citas/modificar', {
          titulo: 'MODIFICACION Y CANCELACION DE CITA',
          ...datos,
          usuario: req.session.usuario,
          error: error.message
        }, error.status);
      } catch (_) {
        return renderizar(res, next, 'parciales/error', {
          titulo: 'No fue posible modificar la cita',
          mensaje: error.message
        }, error.status);
      }
    }

    return next(error);
  }
}

// Cancelar cita.
async function cancelar(req, res, next) {
  try {
    await citasServicio.cancelarCita(
      req.session.usuario,
      req.params.idCita
    );

    return res.redirect('/citas/mis-citas?ok=cancelada');
  } catch (error) {
    if ([400, 403, 404, 409].includes(error.status)) {
      return renderizar(res, next, 'parciales/error', {
        titulo: 'No fue posible cancelar la cita',
        mensaje: error.message
      }, error.status);
    }

    return next(error);
  }
}

module.exports = {
  mostrarMisCitas,
  consultarHorarios,
  mostrarSolicitud,
  solicitar,
  mostrarModificacion,
  modificar,
  cancelar
};
