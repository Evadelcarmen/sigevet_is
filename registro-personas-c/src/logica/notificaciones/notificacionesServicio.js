'use strict';
// Patron Observador: los modulos solo "encolan" el aviso (dentro de su transaccion); el envio real lo hace
// la tarea programada en segundo plano. Asi un fallo del correo nunca impide guardar una cita (RF-40, RNF-21).
const repo = require('../../datos/repositorios/notificacionRepositorio');
const { enviarCorreo } = require('../adaptadores/correoAdaptador');

const TIPO = Object.freeze({
  CITA_CONFIRMADA: 'Cita confirmada',
  CITA_MODIFICADA: 'Cita modificada',
  CITA_CANCELADA: 'Cita cancelada',
  CITA_RECHAZADA: 'Cita rechazada',
  RECORDATORIO: 'Recordatorio de cita',
  RECOMENDACION_REVISION: 'Recomendación de revisión',
});

/** Uso desde otros modulos:  await notificaciones.encolar({ idPropietario, idCita, tipo: TIPO.CITA_CANCELADA }, cx) */
async function encolar(datos, cx) { return repo.insertar(datos, cx); }

const escapar = (t) => String(t ?? '').replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fecha = (f) => (f ? String(f).slice(0, 10).split('-').reverse().join('/') : '');
const hora = (h) => (h ? String(h).slice(0, 5) : '');

// RF-40: el correo incluye mascota, servicio, fecha, hora y medico. RNF-16: solo informacion operativa.
function construirCorreo(n) {
  const lineas = [`Hola ${n.propietario}:`, '', `Notificación de la clínica Bienestar Animal: ${n.Tipo}.`];
  if (n.mascota) {
    lineas.push('', `Mascota: ${n.mascota}`, `Servicio: ${n.servicio || ''}`,
      `Fecha: ${fecha(n.Fecha)}`, `Hora: ${hora(n.Hora)}`, `Médico: ${n.medico || ''}`);
  }
  const texto = lineas.join('\n');
  const html = lineas.map((l) => (l ? `<p>${escapar(l)}</p>` : '')).join('');
  return { asunto: `SIGEVET - ${n.Tipo}`, texto, html };
}

let procesando = false; // evita que dos corridas se encimen y manden el mismo correo dos veces

async function procesarCola() {
  if (procesando) return 0;
  procesando = true;
  let enviadas = 0;
  try {
    for (const n of await repo.pendientesDeEnvio(20)) {
      try {
        const { asunto, texto, html } = construirCorreo(n);
        await enviarCorreo({ para: n.correo, asunto, texto, html });
        await repo.marcar(n.idNotificacion, repo.ESTADO.ENVIADA);
        enviadas += 1;
      } catch (err) {
        console.error(`[Notificaciones] Falló el envío #${n.idNotificacion}:`, err.message);
        await repo.marcar(n.idNotificacion, repo.ESTADO.ERROR).catch(() => {});
      }
    }
  } finally {
    procesando = false;
  }
  return enviadas;
}

async function encolarRecordatorios() { return repo.encolarRecordatoriosDeManana(); }

module.exports = { TIPO, encolar, construirCorreo, procesarCola, encolarRecordatorios };
