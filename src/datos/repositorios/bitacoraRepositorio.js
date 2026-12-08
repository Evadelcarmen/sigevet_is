'use strict';
// La bitacora es solo de insercion y consulta: aqui no existe ningun UPDATE ni DELETE (RF-42).
const { pool } = require('../conexion');

async function insertar({ idUsuario, tipoEvento, entidadAfectada, descripcion }, cx = pool) {
  await cx.query(
    `INSERT INTO Bitacora_de_Auditoria (idUsuario, FechaHora, TipoEvento, EntidadAfectada, Descripcion)
     VALUES (:idUsuario, NOW(), :tipoEvento, :entidadAfectada, :descripcion)`,
    { idUsuario, tipoEvento, entidadAfectada, descripcion });
}

// Filtros de UI-26: usuario, rango de fechas y tipo de evento.
async function listar({ idUsuario, desde, hasta, tipoEvento, limite = 100 } = {}) {
  const where = [];
  const params = {};
  if (idUsuario) { where.push('b.idUsuario = :idUsuario'); params.idUsuario = idUsuario; }
  if (desde)     { where.push('b.FechaHora >= :desde'); params.desde = `${desde} 00:00:00`; }
  if (hasta)     { where.push('b.FechaHora <= :hasta'); params.hasta = `${hasta} 23:59:59`; }
  if (tipoEvento){ where.push('b.TipoEvento = :tipoEvento'); params.tipoEvento = tipoEvento; }
  const n = Math.min(Math.max(parseInt(limite, 10) || 100, 1), 500); // entero acotado: seguro para LIMIT
  const [filas] = await pool.query(
    `SELECT b.idEvento, b.FechaHora, u.nombrecompleto AS usuario, r.nombre AS rol,
            b.TipoEvento, b.EntidadAfectada, b.Descripcion
       FROM Bitacora_de_Auditoria b
       INNER JOIN Usuario u ON u.idUsuario = b.idUsuario
       INNER JOIN Rol r ON r.idRol = u.idRol
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY b.FechaHora DESC, b.idEvento DESC
      LIMIT ${n}`,
    params);
  return filas;
}

async function tiposDeEvento() {
  const [filas] = await pool.query('SELECT DISTINCT TipoEvento FROM Bitacora_de_Auditoria ORDER BY TipoEvento');
  return filas.map((f) => f.TipoEvento);
}

// Ultimo evento de una lista de tipos para un usuario (usa el indice idUsuario + FechaHora).
async function ultimoEventoDe(idUsuario, tipos, cx = pool) {
  const [filas] = await cx.query(
    `SELECT TipoEvento FROM Bitacora_de_Auditoria
      WHERE idUsuario = :idUsuario AND TipoEvento IN (:tipos)
      ORDER BY FechaHora DESC, idEvento DESC LIMIT 1`,
    { idUsuario, tipos });
  return filas[0] ? filas[0].TipoEvento : null;
}

async function usuariosConEventos() {
  const [filas] = await pool.query(
    `SELECT DISTINCT u.idUsuario, u.nombrecompleto
       FROM Bitacora_de_Auditoria b
       INNER JOIN Usuario u ON u.idUsuario = b.idUsuario
      ORDER BY u.nombrecompleto`);
  return filas;
}

module.exports = { insertar, listar, tiposDeEvento, ultimoEventoDe, usuariosConEventos };
