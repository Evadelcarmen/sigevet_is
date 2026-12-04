'use strict';
const { pool } = require('../../datos/conexion');

// Resumen de citas por estado en un rango de fechas
async function obtenerResumenCitas(fechaInicio, fechaFin) {
  const [filas] = await pool.query(
    `SELECT Estado, COUNT(*) AS total
     FROM Cita
     WHERE Fecha BETWEEN :fechaInicio AND :fechaFin
     GROUP BY Estado
     ORDER BY total DESC`,
    { fechaInicio, fechaFin }
  );
  return filas;
}

// Servicios más solicitados/realizados en consultas
async function obtenerServiciosRealizados(fechaInicio, fechaFin) {
  const [filas] = await pool.query(
    `SELECT s.Nombre, COUNT(*) AS cantidad
     FROM Servicio_Realizado sr
     INNER JOIN Servicio s ON sr.idServicio = s.idServicio
     INNER JOIN Consulta co ON sr.idConsulta = co.idConsulta
     WHERE DATE(co.FechaHora) BETWEEN :fechaInicio AND :fechaFin
     GROUP BY s.idServicio, s.Nombre
     ORDER BY cantidad DESC`,
    { fechaInicio, fechaFin }
  );
  return filas;
}

// Consulta de bitácora de auditoría para el Director/Administrador
async function obtenerBitacora(limite = 50) {
  const [filas] = await pool.query(
    `SELECT b.idEvento, b.FechaHora, u.nombrecompleto AS usuario, r.nombre AS rol,
            b.TipoEvento, b.EntidadAfectada, b.Descripcion
     FROM Bitacora_de_Auditoria b
     INNER JOIN Usuario u ON b.idUsuario = u.idUsuario
     INNER JOIN Rol r ON u.idRol = r.idRol
     ORDER BY b.FechaHora DESC
     LIMIT :limite`,
    { limite: Number(limite) }
  );
  return filas;
}

module.exports = {
  obtenerResumenCitas,
  obtenerServiciosRealizados,
  obtenerBitacora,
};