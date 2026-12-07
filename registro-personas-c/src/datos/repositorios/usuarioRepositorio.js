
'use strict';

// Unico lugar donde se escribe SQL sobre Usuario/Rol.
// Cada funcion acepta cx para participar en una transaccion.
const { pool } = require('../conexion');

async function buscarPorCorreo(correo, cx = pool) {
  const [filas] = await cx.query(
    `SELECT
       u.idUsuario,
       u.correo,
       u.nombrecompleto,
       u.contrasena,
       u.Estado,
       r.nombre AS rol
     FROM Usuario u
     INNER JOIN Rol r ON r.idRol = u.idRol
     WHERE u.correo = :correo
     LIMIT 1`,
    { correo }
  );

  return filas[0] || null;
}

async function buscarPorId(idUsuario, cx = pool) {
  const [filas] = await cx.query(
    `SELECT
       u.idUsuario,
       u.correo,
       u.nombrecompleto,
       u.contrasena,
       u.Estado,
       r.nombre AS rol
     FROM Usuario u
     INNER JOIN Rol r ON r.idRol = u.idRol
     WHERE u.idUsuario = :idUsuario
     LIMIT 1`,
    { idUsuario }
  );

  return filas[0] || null;
}

async function actualizarContrasena(idUsuario, hash, cx = pool) {
  await cx.query(
    `UPDATE Usuario
        SET contrasena = :hash
      WHERE idUsuario = :idUsuario`,
    { hash, idUsuario }
  );
}

// Actualizar únicamente el nombre y correo de una cuenta.
async function actualizarDatosBasicos(
  idUsuario,
  { nombrecompleto, correo },
  cx = pool
) {
  const [resultado] = await cx.query(
    `UPDATE Usuario
        SET nombrecompleto = :nombrecompleto,
            correo = :correo
      WHERE idUsuario = :idUsuario`,
    { idUsuario, nombrecompleto, correo }
  );

  return resultado.affectedRows;
}

async function crear(
  { nombreRol, correo, nombrecompleto, contrasenaHash },
  cx = pool
) {
  const [resultado] = await cx.query(
    `INSERT INTO Usuario
      (idRol, correo, nombrecompleto, contrasena, Estado)
     SELECT
       idRol,
       :correo,
       :nombrecompleto,
       :contrasenaHash,
       TRUE
     FROM Rol
     WHERE nombre = :nombreRol`,
    { nombreRol, correo, nombrecompleto, contrasenaHash }
  );

  return resultado.insertId;
}

module.exports = {
  buscarPorCorreo,
  buscarPorId,
  actualizarContrasena,
  actualizarDatosBasicos,
  crear
};
