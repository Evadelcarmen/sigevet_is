
'use strict';

const clinicaRepositorio = require('../../datos/repositorios/clinicaRepositorio');

// Número máximo de consultas recientes que se mostrarán en UI-08.
const LIMITE_CONSULTAS_RECIENTES = 5;

// Convertir y validar el identificador del paciente.
function validarIdPaciente(valor) {
  const idPaciente = Number(valor);

  if (
    !Number.isSafeInteger(idPaciente) ||
    idPaciente <= 0
  ) {
    const error = new Error('El identificador del paciente no es válido.');
    error.status = 400;
    throw error;
  }

  return idPaciente;
}

// Obtener el resumen clínico sin modificar ningún registro.
async function obtenerResumen(valorIdPaciente) {
  const idPaciente = validarIdPaciente(valorIdPaciente);

  const paciente = await clinicaRepositorio.pacienteConExpediente(
    idPaciente
  );

  if (!paciente) {
    const error = new Error('No se encontró el paciente solicitado.');
    error.status = 404;
    throw error;
  }

  let consultas = [];

  if (paciente.idExpediente) {
    consultas = await clinicaRepositorio.consultasDeExpediente(
      paciente.idExpediente
    );
  }

  const vacunas = await clinicaRepositorio.cartilla(idPaciente);

  return {
    paciente: {
      idPaciente: paciente.idPaciente,
      nombre: paciente.Nombre,
      especie: paciente.Especie,
      raza: paciente.Raza,
      propietario: paciente.propietario,
      idExpediente: paciente.idExpediente
    },

    totalConsultas: consultas.length,

    consultas: consultas
      .slice(0, LIMITE_CONSULTAS_RECIENTES)
      .map(consulta => ({
        idConsulta: consulta.idConsulta,
        fecha: consulta.FechaHora,
        diagnostico: consulta.Diagnostico,
        tratamiento: consulta.Tratamiento,
        recomendaciones: consulta.Recomendaciones,
        fechaRevision: consulta.FechaSugeridaRevision,
        veterinario: consulta.veterinario
      })),

    vacunas: vacunas.map(vacuna => ({
      nombre: vacuna.vacuna,
      fechaAplicacion: vacuna.FechaAplicacion,
      dosis: vacuna.DosisAplicada,
      proximaAplicacion: vacuna.ProximaAplicacion,
      veterinario: vacuna.veterinario
    }))
  };
}

module.exports = {
  obtenerResumen
};
