'use strict';
// Configuracion de Express. Se separa de server.js para poder probarla con Supertest.
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const config = require('./config');
const { csrf } = require('./presentacion/middleware/csrf');
const { mostrarError } = require('./presentacion/middleware/vistas');

function crearApp() {
  const app = express();

  // alwaysdata entrega HTTPS por un proxy: sin esto las cookies "secure" no funcionan.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // RNF-14: cifrado en transito. Se activa con FORZAR_HTTPS=true tras probar el sitio.
  if (config.forzarHttps) {
    app.use((req, res, siguiente) => {
      if (req.secure) return siguiente();
      return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
    });
  }

  // RNF-15: cabeceras de seguridad. Se permiten las librerias del CDN (Bootstrap, FullCalendar, Chart.js).
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://cdn.jsdelivr.net'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net'],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'", 'https://cdn.jsdelivr.net'],
        connectSrc: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
  }));

  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(express.json({ limit: '100kb' }));

  // Vistas y archivos estaticos (capa de presentacion)
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'presentacion', 'vistas'));
  app.use(express.static(path.join(__dirname, 'presentacion', 'public')));

  // RNF-09: sesion que se invalida por inactividad. `rolling` renueva el plazo con cada peticion.
  // Nota: el almacen en memoria se pierde al reiniciar el proceso; basta para esta etapa.
  app.use(session({
    name: 'sigevet.sid',
    secret: config.sesion.secreto,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.produccion,
      maxAge: config.sesion.minutos * 60 * 1000,
    },
  }));

  // RNF-15: token CSRF en todos los formularios POST (ver middleware/csrf.js)
  app.use(csrf);
  app.use((req, res, siguiente) => {
    res.locals.usuario = req.session ? req.session.usuario || null : null;
    siguiente();
  });

  app.use('/', require('./presentacion/rutas'));

  // 404
  app.use((req, res) => {
    res.status(404).send('Página no encontrada');
  });

  // RNF-33: los errores tecnicos van al registro del servidor, no a la bitacora de auditoria,
  // y al usuario solo se le muestra un mensaje general.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, siguiente) => {
    if (err.status === 403) { // token CSRF invalido o vencido
      return mostrarError(res, siguiente, 403, 'Solicitud no válida', 'La página expiró. Recárguela e intente de nuevo.');
    }
    console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err);
    return res.status(500).send('Ocurrió un error en el sistema. Intente de nuevo más tarde.');
  });

  return app;
}

module.exports = crearApp;
