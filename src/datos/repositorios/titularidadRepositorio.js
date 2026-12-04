'use strict';
// Consultas de titularidad (RNF-11): que mascotas y citas pertenecen a un propietario.
// Se consulta el propietario ACTUAL del paciente, asi que tras una transferencia (UI-08)
// el dueño anterior pierde el acceso de inmediato.
const { pool } = require('../conexion');

async function esDuenoDePaciente(idUsuario, idPaciente, cx = pool) {
  const [filas] = await cx.query(
    `SELECT 1
       FROM Paciente p
       INNER JOIN Propietario pr ON pr.idPropietario = p.idPropietario
      WHERE p.idPaciente = :idPaciente AND pr.idUsuario = :idUsuario
      LIMIT 1`,
    { idPaciente, idUsuario });
  return filas.length > 0;
}

async function esDuenoDeCita(idUsuario, idCita, cx = pool) {
  // La cita pertenece a la mascota; se valida con el titular actual de la mascota.
  const [filas] = await cx.query(
    `SELECT 1
       FROM Cita c
       INNER JOIN Paciente p ON p.idPaciente = c.idPaciente
       INNER JOIN Propietario pr ON pr.idPropietario = p.idPropietario
      WHERE c.idCita = :idCita AND pr.idUsuario = :idUsuario
      LIMIT 1`,
    { idCita, idUsuario });
  return filas.length > 0;
}

module.exports = { esDuenoDePaciente, esDuenoDeCita };
