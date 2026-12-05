'use strict';
// Aqui se montan las rutas de cada area. Cada integrante agrega SU archivo y la linea correspondiente.
const express = require('express');
const { probarConexion } = require('../../datos/conexion');
const { requerirSesion, requerirRol } = require('../middleware');
const { ROLES } = require('../../config/roles');

const router = express.Router();

// Comprobacion de salud (publica)
router.get('/salud', async (req, res) => {
  let bd = false;
  try { bd = await probarConexion(); } catch (_) { /* se reporta abajo */ }
  res.status(bd ? 200 : 503).json({ estado: bd ? 'ok' : 'sin-base-de-datos', hora: new Date().toISOString() });
});

// Publicas: inicio de sesion, cierre y recuperacion de contraseña
router.use('/', require('./seguridad'));

// Protegidas por sesion
router.use('/panel', requerirSesion, require('./panel'));
router.use('/reportes', requerirSesion, require('./reportes'));
router.use('/bitacora', requerirSesion, require('./bitacora'));
router.use('/notificaciones', requerirSesion, require('./notificaciones'));

// router.use('/personas', requerirSesion, requerirRol(ROLES.RECEPCIONISTA, ROLES.ADMINISTRADOR), require('./personas'));
// router.use('/citas', requerirSesion, require('./citas'));
// router.use('/clinica', requerirSesion, requerirRol(ROLES.MEDICO, ROLES.DIRECTOR), require('./clinica'));
// router.use('/administracion', requerirSesion, requerirRol(ROLES.ADMINISTRADOR), require('./administracion'));

module.exports = router;
