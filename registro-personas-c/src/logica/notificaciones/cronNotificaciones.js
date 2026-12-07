'use strict';
const cron = require('node-cron');
const notificaciones = require('./notificacionesServicio');

let tareas = [];

function iniciarTareasProgramadas() {
  if (tareas.length) return tareas; // no duplicar si se llama dos veces

  // Cada 2 minutos: enviar los correos pendientes (y reintentar los fallidos de la ultima hora).
  tareas.push(cron.schedule('*/2 * * * *', () => {
    notificaciones.procesarCola().catch((e) => console.error('[Cron] Cola de correos:', e.message));
  }));

  // Todos los dias a las 18:00 (hora del servidor): recordatorio de las citas confirmadas de manana.
  tareas.push(cron.schedule('0 18 * * *', () => {
    notificaciones.encolarRecordatorios()
      .then((n) => console.log(`[Cron] Recordatorios encolados: ${n}`))
      .catch((e) => console.error('[Cron] Recordatorios:', e.message));
  }));
  return tareas;
}

function detenerTareasProgramadas() {
  tareas.forEach((t) => t.stop());
  tareas = [];
}

module.exports = { iniciarTareasProgramadas, detenerTareasProgramadas };
