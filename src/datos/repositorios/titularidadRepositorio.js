
'use strict';

// Consultas de titularidad (RNF-11): que mascotas y citas pertenecen
// a un propietario. Se consulta siempre el propietario actual del paciente.
const { pool } = require('../conexion');

// Comprobar si una mascota pertenece actualmente a un usuario.
async function esDuenoDePaciente(idUsuario, idPaciente, cx = pool) {
  const [filas] = await cx.query(
    `SELECT 1
       FROM Paciente p
       INNER JOIN Propietario pr
         ON pr.idPropietario = p.idPropietario
      WHERE p.idPaciente = :idPaciente
        AND pr.idUsuario = :idUsuario
      LIMIT 1`,
    { idPaciente, idUsuario }
  );

  return filas.length > 0;
}

// Comprobar si una cita pertenece a una mascota del usuario actual.
async function esDuenoDeCita(idUsuario, idCita, cx = pool) {
  const [filas] = await cx.query(
    `SELECT 1
       FROM Cita c
       INNER JOIN Paciente p
         ON p.idPaciente = c.idPaciente
       INNER JOIN Propietario pr
         ON pr.idPropietario = p.idPropietario
      WHERE c.idCita = :idCita
        AND pr.idUsuario = :idUsuario
      LIMIT 1`,
    { idCita, idUsuario }
  );

  return filas.length > 0;
}

// Consultar una mascota y su propietario actual para UI-08.
// FOR UPDATE protege el registro durante la transacción de transferencia.
async function buscarPacienteParaCambio(idPaciente, cx = pool) {
  const [filas] = await cx.query(
    `SELECT
       p.idPaciente,
       p.Nombre AS nombrePaciente,
       p.Especie AS especie,
       p.idPropietario,
       pr.idUsuario AS idUsuarioPropietario,
       u.nombrecompleto AS nombrePropietario
     FROM Paciente p
     INNER JOIN Propietario pr
       ON pr.idPropietario = p.idPropietario
     INNER JOIN Usuario u
       ON u.idUsuario = pr.idUsuario
     WHERE p.idPaciente = :idPaciente
     LIMIT 1
     FOR UPDATE`,
    { idPaciente }
  );

  return filas[0] || null;
}

// Consultar al nuevo propietario y comprobar que tenga cuenta activa.
async function buscarPropietarioParaCambio(idPropietario, cx = pool) {
  const [filas] = await cx.query(
    `SELECT
       pr.idPropietario,
       pr.idUsuario,
       u.nombrecompleto,
       u.correo,
       u.Estado,
       r.nombre AS rol
     FROM Propietario pr
     INNER JOIN Usuario u
       ON u.idUsuario = pr.idUsuario
     INNER JOIN Rol r
       ON r.idRol = u.idRol
     WHERE pr.idPropietario = :idPropietario
     LIMIT 1`,
    { idPropietario }
  );

  return filas[0] || null;
}

// Actualizar únicamente la titularidad de una mascota.
// El expediente clínico y las citas permanecen intactos.
async function actualizarTitularidad(
  idPaciente,
  idPropietario,
  cx = pool
) {
  const [resultado] = await cx.query(
    `UPDATE Paciente
        SET idPropietario = :idPropietario
      WHERE idPaciente = :idPaciente`,
    { idPaciente, idPropietario }
  );

  return resultado.affectedRows;
}

module.exports = {
  esDuenoDePaciente,
  esDuenoDeCita,
  buscarPacienteParaCambio,
  buscarPropietarioParaCambio,
  actualizarTitularidad
};
