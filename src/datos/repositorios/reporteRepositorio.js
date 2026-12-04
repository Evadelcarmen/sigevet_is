'use strict';
// Consultas de solo lectura para los reportes del Director (RF-41).
const { pool } = require('../conexion');

async function citasPorEstado(desde, hasta) {
  const [f] = await pool.query(
    `SELECT Estado, COUNT(*) AS total
       FROM Cita WHERE Fecha BETWEEN :desde AND :hasta
      GROUP BY Estado ORDER BY total DESC`, { desde, hasta });
  return f;
}

async function consultasAtendidas(desde, hasta) {
  const [f] = await pool.query(
    `SELECT COUNT(*) AS total FROM Consulta
      WHERE DATE(FechaHora) BETWEEN :desde AND :hasta`, { desde, hasta });
  return f[0].total;
}

async function serviciosRealizados(desde, hasta) {
  const [f] = await pool.query(
    `SELECT s.Nombre, COUNT(*) AS cantidad
       FROM Servicio_Realizado sr
       INNER JOIN Servicio s ON s.idServicio = sr.idServicio
       INNER JOIN Consulta co ON co.idConsulta = sr.idConsulta
      WHERE DATE(co.FechaHora) BETWEEN :desde AND :hasta
      GROUP BY s.idServicio, s.Nombre ORDER BY cantidad DESC`, { desde, hasta });
  return f;
}

// Carga de trabajo por veterinario: citas atendidas (Finalizada) y total programado.
async function cargaPorVeterinario(desde, hasta) {
  const [f] = await pool.query(
    `SELECT u.nombrecompleto AS veterinario,
            COUNT(*) AS programadas,
            SUM(c.Estado = 'Finalizada') AS atendidas
       FROM Cita c
       INNER JOIN Veterinario v ON v.idVeterinario = c.idVeterinario
       INNER JOIN Usuario u ON u.idUsuario = v.idUsuario
      WHERE c.Fecha BETWEEN :desde AND :hasta
      GROUP BY v.idVeterinario, u.nombrecompleto ORDER BY atendidas DESC`, { desde, hasta });
  return f;
}

module.exports = { citasPorEstado, consultasAtendidas, serviciosRealizados, cargaPorVeterinario };
