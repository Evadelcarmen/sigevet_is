'use strict';
const express = require('express');
const { probarConexion } = require('../../datos/conexion');
const { requerirSesion, requerirRol } = require('../middleware');

const router = express.Router();

// Comprobación de salud (pública)
router.get('/salud', async (req, res) => {
  let bd = false;
  try { bd = await probarConexion(); } catch (_) { /* se reporta abajo */ }
  res.status(bd ? 200 : 503).json({
    estado: bd ? 'ok' : 'sin-base-de-datos',
    hora: new Date().toISOString(),
  });
});

// Rutas públicas de acceso (login / logout)
router.use('/', require('./seguridad'));

// Rutas protegidas por sesión y rol (cada integrante conecta aquí su archivo)
router.use('/reportes', requerirSesion, requerirRol('Director', 'Administrador'), require('./reportes'));
// router.use('/personas', requerirSesion, require('./personas'));
// router.use('/citas', requerirSesion, require('./citas'));
// router.use('/clinica', requerirSesion, require('./clinica'));
// router.use('/administracion', requerirSesion, requerirRol('Administrador', 'Director'), require('./administracion'));

module.exports = router;