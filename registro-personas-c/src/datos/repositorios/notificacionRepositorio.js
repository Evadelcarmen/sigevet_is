'use strict';
const { pool } = require('../conexion');

// Estados de EstadoEnvio usados por la cola de correos.
const ESTADO = Object.freeze({ PENDIENTE: 'Pendiente', ENVIADA: 'Enviado', ERROR: 'Error' });

async function insertar({ idPropietario, idCita = null, idConsulta = null, tipo }, cx = pool) {
  const [r] = await cx.query(
    `INSERT INTO Notificacion (idPropietario, idCita, idConsulta, Tipo, FechaHoraEmision, EstadoEnvio)
     VALUES (:idPropietario, :idCita, :idConsulta, :tipo, NOW(), :estado)`,
    { idPropietario, idCita, idConsulta, tipo, estado: ESTADO.PENDIENTE });
  return r.insertId;
}

// Pendientes de envio, mas los que fallaron en la ultima hora (reintento, RNF-21).
async function pendientesDeEnvio(limite = 20) {
  const n = Math.min(Math.max(parseInt(limite, 10) || 20, 1), 100);
  const [filas] = await pool.query(
    `SELECT n.idNotificacion, n.Tipo, u.correo, u.nombrecompleto AS propietario,
            c.Fecha, c.Hora, p.Nombre AS mascota, s.Nombre AS servicio, uv.nombrecompleto AS medico
       FROM Notificacion n
       INNER JOIN Propietario pr ON pr.idPropietario = n.idPropietario
       INNER JOIN Usuario u ON u.idUsuario = pr.idUsuario
       LEFT JOIN Cita c ON c.idCita = n.idCita
       LEFT JOIN Paciente p ON p.idPaciente = c.idPaciente
       LEFT JOIN Servicio s ON s.idServicio = c.idServicio
       LEFT JOIN Veterinario v ON v.idVeterinario = c.idVeterinario
       LEFT JOIN Usuario uv ON uv.idUsuario = v.idUsuario
      WHERE n.EstadoEnvio = :pendiente
         OR (n.EstadoEnvio = :error AND n.FechaHoraEmision >= NOW() - INTERVAL 1 HOUR)
      ORDER BY n.FechaHoraEmision ASC
      LIMIT ${n}`,
    { pendiente: ESTADO.PENDIENTE, error: ESTADO.ERROR });
  return filas;
}

async function marcar(idNotificacion, estado) {
  await pool.query('UPDATE Notificacion SET EstadoEnvio = :estado WHERE idNotificacion = :idNotificacion',
    { estado, idNotificacion });
}

// Recordatorio de proximidad (RF-40): citas confirmadas de manana que aun no tienen recordatorio.
async function encolarRecordatoriosDeManana() {
  const [r] = await pool.query(
    `INSERT INTO Notificacion (idPropietario, idCita, Tipo, FechaHoraEmision, EstadoEnvio)
     SELECT c.idPropietario, c.idCita, 'Recordatorio de cita', NOW(), :pendiente
       FROM Cita c
      WHERE c.Fecha = DATE_ADD(CURDATE(), INTERVAL 1 DAY)
        AND c.Estado = 'Confirmada'
        AND NOT EXISTS (SELECT 1 FROM Notificacion n
                         WHERE n.idCita = c.idCita AND n.Tipo = 'Recordatorio de cita')`,
    { pendiente: ESTADO.PENDIENTE });
  return r.affectedRows;
}

module.exports = { ESTADO, insertar, pendientesDeEnvio, marcar, encolarRecordatoriosDeManana };
