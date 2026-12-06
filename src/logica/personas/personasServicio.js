
'use strict';

const personasRepositorio = require('../../datos/repositorios/personasRepositorio');

// Buscar un paciente por su identificador.
async function buscarPaciente(idPaciente, cx) {
  const id = Number(idPaciente);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('El identificador del paciente no es válido.');
  }

  return personasRepositorio.buscarPaciente(id, cx);
}

// Buscar un propietario por su identificador.
async function buscarPropietario(idPropietario, cx) {
  const id = Number(idPropietario);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('El identificador del propietario no es válido.');
  }

  return personasRepositorio.buscarPropietario(id, cx);
}

module.exports = {
  buscarPaciente,
  buscarPropietario
};
