'use strict';
// Proteccion CSRF (RNF-15): cada formulario POST debe llevar el token de la sesion.
// En las vistas EJS:  <input type="hidden" name="_csrf" value="<%= csrfToken %>">
// Para fetch/AJAX: cabecera  X-CSRF-Token: <token>
const crypto = require('crypto');

function csrf(req, res, next) {
  if (!req.session) return next();
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(24).toString('hex');
  res.locals.csrfToken = req.session.csrf;

  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const enviado = (req.body && req.body._csrf) || req.get('x-csrf-token') || '';
  const a = Buffer.from(String(enviado));
  const b = Buffer.from(req.session.csrf);
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) return next();

  const err = new Error('Token CSRF inválido');
  err.status = 403;
  return next(err);
}

module.exports = { csrf };
