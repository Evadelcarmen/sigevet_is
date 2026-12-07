'use strict';
// Controlador de UI-04 (Buzon de notificaciones). Recibe la accion de la pantalla y pide el trabajo a la logica.
const buzon = require('../../../logica/notificaciones/buzonServicio');
const { renderizar, mostrarError } = require('../../middleware/vistas');

const quiereJson = (req) => String(req.get('accept') || '').includes('application/json');

async function mostrarBuzon(req, res, next) {
  try {
    const usuario = req.session.usuario;
    // El filtro usa las palabras del documento. Por defecto se muestran los pendientes.
    const filtro = ['Pendiente', 'Atendida', 'Todas'].includes(req.query.estado) ? req.query.estado : 'Pendiente';
    const avisos = await buzon.listar({
      rol: usuario.rol, idUsuario: usuario.idUsuario, estado: filtro === 'Todas' ? '' : filtro,
    });
    const totalPendientes = filtro === 'Pendiente'
      ? avisos.length
      : (await buzon.listar({ rol: usuario.rol, idUsuario: usuario.idUsuario, estado: 'Pendiente' })).length;
    return renderizar(res, next, 'notificaciones/buzon', {
      titulo: 'Buzón de notificaciones',
      totalPendientes,
      usuario,
      avisos,
      filtroActual: filtro,
      mensajeVacio: filtro === 'Atendida' ? 'No tiene notificaciones atendidas.' : 'No tiene notificaciones pendientes.',
    });
  } catch (err) {
    return next(err);
  }
}

async function marcarAtendida(req, res, next) {
  try {
    const usuario = req.session.usuario;
    await buzon.marcarAtendida({ rol: usuario.rol, idUsuario: usuario.idUsuario, idNotificacion: req.params.id });
    if (quiereJson(req)) return res.json({ ok: true, mensaje: 'Notificación marcada como atendida.' });
    return res.redirect('/notificaciones');
  } catch (err) {
    if (err.status === 403 || err.status === 400) {
      if (quiereJson(req)) return res.status(err.status).json({ ok: false, mensaje: err.message });
      return mostrarError(res, next, err.status, 'Acceso denegado', err.message);
    }
    return next(err);
  }
}

module.exports = { mostrarBuzon, marcarAtendida };
