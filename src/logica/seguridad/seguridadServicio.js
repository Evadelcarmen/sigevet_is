'use strict';
const bcrypt = require('bcryptjs');
const { pool } = require('../../datos/conexion');

const COSTO_HASH = 10;

async function cifrarContrasena(textoPlano) {
  return bcrypt.hash(textoPlano, COSTO_HASH);
}

async function verificarContrasena(textoPlano, hashGuardado) {
  return bcrypt.compare(textoPlano, hashGuardado);
}

// Inserta evento inmutable en Bitacora_de_Auditoria (acepta cx si va dentro de unidadDeTrabajo)
async function registrarBitacora({ idUsuario, tipoEvento, entidadAfectada, descripcion }, cx = pool) {
  await cx.execute(
    `INSERT INTO Bitacora_de_Auditoria (idUsuario, FechaHora, TipoEvento, EntidadAfectada, Descripcion)
     VALUES (:idUsuario, NOW(), :tipoEvento, :entidadAfectada, :descripcion)`,
    { idUsuario, tipoEvento, entidadAfectada, descripcion }
  );
}

// Busca un usuario activo con su rol para iniciar sesión
async function autenticarUsuario(correo, contrasenaPlana) {
  const [filas] = await pool.query(
    `SELECT u.idUsuario, u.correo, u.nombrecompleto, u.contrasena, u.Estado, r.nombre AS rol
     FROM Usuario u
     INNER JOIN Rol r ON u.idRol = r.idRol
     WHERE u.correo = :correo
     LIMIT 1`,
    { correo }
  );

  if (filas.length === 0 || !filas[0].Estado) return null;

  const usuario = filas[0];
  const valida = await verificarContrasena(contrasenaPlana, usuario.contrasena);
  if (!valida) return null;

  return {
    idUsuario: usuario.idUsuario,
    correo: usuario.correo,
    nombre: usuario.nombrecompleto,
    rol: usuario.rol,
  };
}

module.exports = {
  cifrarContrasena,
  verificarContrasena,
  registrarBitacora,
  autenticarUsuario,
};