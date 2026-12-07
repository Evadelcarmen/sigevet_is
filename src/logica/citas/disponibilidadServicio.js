'use strict';
// Contrato para E y para el resto del modulo de citas:
//   disponibilidad(idVeterinario, fecha, duracion)  ->  ['09:00', '09:15', ...]
const citasRepo = require('../../datos/repositorios/citasRepositorio');
const adminRepo = require('../../datos/repositorios/administracionRepositorio');
const { calcularHuecos, validarHorario } = require('./disponibilidad');

// Turnos semanales del veterinario (tabla de B). Las filas con EstadoAusencia verdadero
// las descarta disponibilidad.js, asi que las ausencias ya quedan descontadas.
// Con `cx` participa en la transaccion de quien llama; sin `cx`, listarTurnos usa el pool.
async function obtenerTurnos(idVeterinario, cx) {
  const todos = await adminRepo.listarTurnos(cx);
  return todos.filter((t) => Number(t.idVeterinario) === Number(idVeterinario));
}

// opciones: { turnos, cx, ahora } (todas opcionales)
async function disponibilidad(idVeterinario, fecha, duracion, { turnos, cx, ahora } = {}) {
  const turnosVet = turnos ?? await obtenerTurnos(idVeterinario, cx);
  const citasOcupadas = await citasRepo.listarOcupadasDelDia(idVeterinario, fecha, cx);
  return calcularHuecos({ turnos: turnosVet, citasOcupadas, fecha, duracion, ahora });
}

// Para crear, modificar o confirmar una cita. idCitaExcluir: la cita que se esta modificando,
// para que no choque consigo misma. Dentro de una transaccion, pasar cx.
async function validarHorarioCita({ idVeterinario, fecha, hora, duracion, idCitaExcluir, turnos, cx, ahora }) {
  const turnosVet = turnos ?? await obtenerTurnos(idVeterinario, cx);
  const ocupadas = await citasRepo.listarOcupadasDelDia(idVeterinario, fecha, cx);
  const citasOcupadas = ocupadas.filter((c) => c.idCita !== idCitaExcluir);
  return validarHorario({ turnos: turnosVet, citasOcupadas, fecha, hora, duracion, ahora });
}

module.exports = { disponibilidad, validarHorarioCita };