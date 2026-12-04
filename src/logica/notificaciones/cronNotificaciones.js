'use strict';
const cron = require('node-cron');
const { pool } = require('../../datos/conexion');
const { enviarCorreo } = require('../adaptadores/correoAdaptador');

async function procesarColaNotificaciones() {
  const [pendientes] = await pool.query(
    `SELECT n.idNotificacion, n.Tipo, u.correo, u.nombrecompleto,
            c.Fecha, c.Hora, p.Nombre AS mascota
     FROM Notificacion n
     INNER JOIN Propietario pr ON n.idPropietario = pr.idPropietario
     INNER JOIN Usuario u ON pr.idUsuario = u.idUsuario
     LEFT JOIN Cita c ON n.idCita = c.idCita
     LEFT JOIN Paciente p ON c.idPaciente = p.idPaciente
     WHERE n.EstadoEnvio = 'Pendiente'
     ORDER BY n.FechaHoraEmision ASC
     LIMIT 20`
  );

  for (const item of pendientes) {
    try {
      // RNF-16: contenido limitado a información operativa de la cita
      const asunto = `SIGEVET - ${item.Tipo}`;
      const texto = `Hola ${item.nombrecompleto}, te notificamos sobre tu cita (${item.Tipo}) ` +
        (item.mascota ? `para ${item.mascota} el ${item.Fecha} a las ${item.Hora}.` : 'en Clínica Bienestar Animal.');

      await enviarCorreo({
        para: item.correo,
        asunto,
        texto,
        html: `<p>${texto}</p>`,
      });

      await pool.execute(
        `UPDATE Notificacion SET EstadoEnvio = 'Enviada' WHERE idNotificacion = :id`,
        { id: item.idNotificacion }
      );
    } catch (err) {
      // RNF-21: tolerar falla de correo sin tumbar el proceso
      console.error(`[Cron Correo] Error enviando notificación #${item.idNotificacion}:`, err.message);
      await pool.execute(
        `UPDATE Notificacion SET EstadoEnvio = 'Error' WHERE idNotificacion = :id`,
        { id: item.idNotificacion }
      );
    }
  }
}

function iniciarTareasProgramadas() {
  // Ejecuta cada 2 minutos
  cron.schedule('*/2 * * * *', () => {
    procesarColaNotificaciones().catch((err) => {
      console.error('[Cron Correo] Error general:', err.message);
    });
  });
}

module.exports = { iniciarTareasProgramadas, procesarColaNotificaciones };