
'use strict';

const personasServicio = require('../../../logica/personas/personasServicio');
const { renderizar } = require('../../middleware/vistas');

// Mostrar la pantalla de registro.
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
      req.session.usuario
    );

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

module.exports = {
  mostrarRegistro,
  registrar
};
