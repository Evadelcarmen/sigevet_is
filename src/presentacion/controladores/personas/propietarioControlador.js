
'use strict';

const propietarioServicio = require('../../../logica/personas/propietarioServicio');
const { renderizar } = require('../../middleware/vistas');

// Mostrar los datos personales y las mascotas del propietario.
async function mostrarMisDatos(req, res, next) {
  try {
    const resultado = await propietarioServicio.obtenerMisDatos(
      req.session.usuario
    );

    res.set('Cache-Control', 'no-store');

    return renderizar(res, next, 'personas/mis-datos', {
      titulo: 'Mis datos',
      rutaActiva: 'mis-datos',
      datos: resultado.datos,
      mascotas: resultado.mascotas,
      error: null,
      aviso: null
    });
  } catch (error) {
    if ([403, 404].includes(error.status)) {
      return renderizar(res, next, 'parciales/error', {
        titulo: 'No fue posible consultar tus datos',
        mensaje: error.message
      }, error.status);
    }

    return next(error);
  }
}

// Actualizar únicamente los datos de la cuenta del propietario autenticado.
async function actualizarMisDatos(req, res, next) {
  try {
    await propietarioServicio.actualizarMisDatos(
      req.session.usuario,
      req.body
    );

    const resultado = await propietarioServicio.obtenerMisDatos(
      req.session.usuario
    );

    res.set('Cache-Control', 'no-store');

    return renderizar(res, next, 'personas/mis-datos', {
      titulo: 'Mis datos',
      rutaActiva: 'mis-datos',
      datos: resultado.datos,
      mascotas: resultado.mascotas,
      error: null,
      aviso: 'Tus datos se actualizaron correctamente.'
    });
  } catch (error) {
    if ([400, 403, 404, 409].includes(error.status)) {
      const resultado = await propietarioServicio.obtenerMisDatos(
        req.session.usuario
      );

      return renderizar(res, next, 'personas/mis-datos', {
        titulo: 'Mis datos',
        rutaActiva: 'mis-datos',
        datos: {
          ...resultado.datos,
          nombrecompleto: req.body.nombrecompleto || resultado.datos.nombrecompleto,
          correo: req.body.correo || resultado.datos.correo,
          telefono: req.body.telefono || resultado.datos.telefono,
          domicilio: req.body.domicilio || resultado.datos.domicilio
        },
        mascotas: resultado.mascotas,
        error: error.message,
        aviso: null
      }, error.status);
    }

    return next(error);
  }
}

module.exports = {
  mostrarMisDatos,
  actualizarMisDatos
};
