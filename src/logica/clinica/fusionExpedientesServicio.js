
'use strict';

const fusionRepo = require('../../datos/repositorios/fusionExpedientesRepositorio');

function crearError(mensaje, status = 400) {
  const error = new Error(mensaje);
  error.status = status;
  return error;
}

// Validar identificadores enteros positivos.
function validarIdentificador(valor, nombreCampo) {
  const id = Number(valor);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw crearError(
      `El identificador ${nombreCampo} no es válido.`
    );
  }

  return id;
}

/**
 * UI-15: consultar el expediente clínico de un paciente.
 *
 * Comprueba que el paciente pertenezca al propietario indicado.
 * No modifica el expediente ni las consultas anteriores.
 */
async function consultarExpediente(datos, actor) {
  if (!actor || !actor.idUsuario) {
    throw crearError(
      'Se requiere una sesión válida para consultar el expediente.',
      401
    );
  }

  const idPaciente = validarIdentificador(
    datos.idPaciente,
    'del paciente'
  );

  const idPropietario = validarIdentificador(
    datos.idPropietario,
    'del propietario'
  );

  const expediente = await fusionRepo.buscarExpedienteDePaciente({
    idPaciente,
    idPropietario
  });

  if (!expediente) {
    throw crearError(
      'No se encontró el paciente o no pertenece al propietario indicado.',
      404
    );
  }

  if (!expediente.idExpediente) {
    throw crearError(
      'El paciente todavía no tiene un expediente clínico registrado.',
      409
    );
  }

  return expediente;
}

module.exports = {
  consultarExpediente
};
