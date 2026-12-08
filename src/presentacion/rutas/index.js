
'use strict';

// Aqui se montan las rutas de cada area.
const express = require('express');
const { probarConexion } = require('../../datos/conexion');
const { requerirSesion, requerirRol } = require('../middleware');
const { ROLES } = require('../../config/roles');

const router = express.Router();

// Comprobacion de salud (publica).
router.get('/salud', async (req, res) => {
  let bd = false;

  try {
    bd = await probarConexion();
  } catch (_) {
    // Se reporta el estado de la conexion abajo.
  }

  res.status(bd ? 200 : 503).json({
    estado: bd ? 'ok' : 'sin-base-de-datos',
    hora: new Date().toISOString()
  });
});

// Rutas publicas: inicio de sesion, cierre y recuperacion.
router.use('/', require('./seguridad'));

// Rutas protegidas por sesion.
router.use('/panel', requerirSesion, require('./panel'));
router.use('/reportes', requerirSesion, require('./reportes'));
router.use('/bitacora', requerirSesion, require('./bitacora'));
router.use('/notificaciones', requerirSesion, require('./notificaciones'));

// Modulo de personas: UI-05, UI-06, UI-07 y UI-08 (C).
router.use('/personas', requerirSesion, require('./personas'));

// Modulo de citas: el propietario usa su flujo (citasPropietario, C) y el personal el de D.
// Si una ruta no es del propietario, el control pasa a las rutas de D.
const rutasCitasPropietario = require('./citasPropietario');
const { ROLES: _ROLES } = require('../../config/roles');
router.use(
  '/citas',
  requerirSesion,
  (req, res, next) => (
    req.session.usuario && req.session.usuario.rol === _ROLES.PROPIETARIO
      ? rutasCitasPropietario(req, res, next)
      : next()
  ),
  requerirRol(ROLES.RECEPCIONISTA, ROLES.PROPIETARIO, ROLES.MEDICO, ROLES.DIRECTOR),
  require('./citas')
);

// Modulo clinico: E y consulta de expediente UI-15 (C).
router.use(
  '/clinica',
  requerirSesion,
  requerirRol(ROLES.MEDICO, ROLES.DIRECTOR),
  require('./clinica')
);

// Modulo de administracion (E).
router.use('/administracion', requerirSesion, require('./administracion'));

module.exports = router;
