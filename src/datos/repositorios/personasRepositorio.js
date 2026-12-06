
'use strict';

const { pool } = require('../conexion');

async function buscarPaciente(idPaciente, cx = pool) {
  const [filas] = await cx.query(
    `SELECT
      p.idPaciente,
      p.idPropietario,
      p.Nombre AS nombrePaciente,
      p.Especie,
      p.Raza,
      p.Sexo,
      p.FechaNacimiento,
      p.Peso,
      prop.telefono AS telefonoPropietario,
      prop.Domicilio AS domicilioPropietario,
      u.idUsuario,
      u.nombrecompleto AS nombrePropietario,
      u.correo AS correoPropietario
    FROM Paciente p
    INNER JOIN Propietario prop
      ON prop.idPropietario = p.idPropietario
    INNER JOIN Usuario u
      ON u.idUsuario = prop.idUsuario
    WHERE p.idPaciente = :idPaciente
    LIMIT 1`,
    { idPaciente }
  );

  return filas[0] || null;
}

async function buscarPropietario(idPropietario, cx = pool) {
  const [filas] = await cx.query(
    `SELECT
      prop.idPropietario,
      prop.idUsuario,
      prop.telefono,
      prop.Domicilio,
      u.nombrecompleto,
      u.correo,
      u.Estado
    FROM Propietario prop
    INNER JOIN Usuario u
      ON u.idUsuario = prop.idUsuario
    WHERE prop.idPropietario = :idPropietario
    LIMIT 1`,
    { idPropietario }
  );

  return filas[0] || null;
}

module.exports = {
  buscarPaciente,
  buscarPropietario
};
