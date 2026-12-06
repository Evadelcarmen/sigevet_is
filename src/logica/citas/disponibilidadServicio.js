'use strict';
// Contrato para E y para el resto del modulo de citas:
//   disponibilidad(idVeterinario, fecha, duracion)  ->  ['09:00', '09:15', ...]
const citasRepo = require('../../datos/repositorios/citasRepositorio');
const { calcularHuecos, validarHorario } = require('./disponibilidad');

// Los turnos son de B (administracion.turnos). Mientras no exista, se pueden pasar en opciones.turnos.
async function obtenerTurnos() {
  // TODO(B): reemplazar por administracion.turnos(idVeterinario) cuando B lo publique.
  throw new Error('Falta conectar administracion.turnos(idVeterinario) de B.');
}

// opciones: { turnos, cx, ahora } (todas opcionales)
async function disponibilidad(idVeterinario, fecha, duracion, { turnos, cx, ahora } = {}) {
  const turnosVet = turnos ?? await obtenerTurnos(idVeterinario);
  const citasOcupadas = await citasRepo.listarOcupadasDelDia(idVeterinario, fecha, cx);
  return calcularHuecos({ turnos: turnosVet, citasOcupadas, fecha, duracion, ahora });
}

// Para crear, modificar o confirmar una cita. idCitaExcluir: la cita que se esta modificando,
// para que no choque consigo misma. Dentro de una transaccion, pasar cx.
async function validarHorarioCita({ idVeterinario, fecha, hora, duracion, idCitaExcluir, turnos, cx, ahora }) {
  const turnosVet = turnos ?? await obtenerTurnos(idVeterinario);
  const ocupadas = await citasRepo.listarOcupadasDelDia(idVeterinario, fecha, cx);
  const citasOcupadas = ocupadas.filter((c) => c.idCita !== idCitaExcluir);
  return validarHorario({ turnos: turnosVet, citasOcupadas, fecha, hora, duracion, ahora });
}

module.exports = { disponibilidad, validarHorarioCita };
