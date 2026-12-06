
'use strict';

const personas = require('../../../logica/personas/personasServicio');
const { renderizar } = require('../../middleware/vistas');

// Mostrar la información de un paciente.
async function mostrarPaciente(req, res, next) {
  try {
    const paciente = await personas.buscarPaciente(req.params.idPaciente);

    if (!paciente) {
      return res.status(404).send('No se encontró el paciente solicitado.');
    }

    return renderizar(res, next, 'personas/pacienteDetalle', {
      titulo: 'Información del paciente',
      usuario: req.session.usuario,
      paciente
    });
  } catch (err) {
    return next(err);
  }
}

// Mostrar la información de un propietario.
async function mostrarPropietario(req, res, next) {
  try {
    const propietario = await personas.buscarPropietario(req.params.idPropietario);

    if (!propietario) {
      return res.status(404).send('No se encontró el propietario solicitado.');
    }

    return renderizar(res, next, 'personas/propietarioDetalle', {
      titulo: 'Información del propietario',
      usuario: req.session.usuario,
      propietario
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  mostrarPaciente,
  mostrarPropietario
};

