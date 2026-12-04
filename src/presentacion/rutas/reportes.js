'use strict';
// UI-24 Reportes administrativos (solo Direccion). Se monta en /reportes.
const express = require('express');
const { generarReporte } = require('../../logica/reportes/reportesServicio');
const { requerirRol } = require('../middleware');
const { renderizar } = require('../middleware/vistas');
const { ROLES } = require('../../config/roles');

const router = express.Router();
const hoy = () => new Date().toLocaleDateString('en-CA'); // AAAA-MM-DD en la hora del servidor

router.get('/', requerirRol(ROLES.DIRECTOR), async (req, res, next) => {
  try {
    const desde = req.query.inicio || hoy();
    const hasta = req.query.fin || hoy();
    renderizar(res, next, 'reportes/index', { ...(await generarReporte(desde, hasta)), error: null });
  } catch (err) {
    if (err.status === 400) {
      return renderizar(res, next, 'reportes/index', { error: err.message, desde: req.query.inicio, hasta: req.query.fin }, 400);
    }
    next(err);
  }
});

module.exports = router;
