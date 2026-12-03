'use strict';
// Aqui se montan las rutas de cada area. Cada integrante agrega su archivo:
//   router.use('/citas', require('./citas'));
const express = require('express');
const { probarConexion } = require('../../datos/conexion');

const router = express.Router();

// Comprobacion de salud (no requiere sesion): sirve para saber si la app y la base responden.
router.get('/salud', async (req, res) => {
  let bd = false;
  try { bd = await probarConexion(); } catch (_) { /* se reporta abajo */ }
  res.status(bd ? 200 : 503).json({ estado: bd ? 'ok' : 'sin-base-de-datos', hora: new Date().toISOString() });
});

module.exports = router;
