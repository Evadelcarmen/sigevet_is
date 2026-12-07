'use strict';
// Conexion a MariaDB: un pool compartido por todos los repositorios.
// El limite es bajo a proposito: el plan gratuito de alwaysdata restringe
// las conexiones simultaneas.
const mysql = require('mysql2/promise');
const { bd } = require('../config');

const pool = mysql.createPool({
  host: bd.host,
  port: bd.port,
  user: bd.user,
  password: bd.password,
  database: bd.database,
  waitForConnections: true,
  connectionLimit: bd.limiteConexiones,
  queueLimit: 0,
  charset: 'utf8mb4',
  namedPlaceholders: true,
  dateStrings: true, // las fechas llegan como texto 'YYYY-MM-DD HH:MM:SS' sin cambios de zona
});

async function probarConexion() {
  const [filas] = await pool.query('SELECT 1 AS ok');
  return filas[0].ok === 1;
}

module.exports = { pool, probarConexion };
