'use strict';
const express = require('express');
const {
  obtenerResumenCitas,
  obtenerServiciosRealizados,
  obtenerBitacora,
} = require('../../logica/reportes/reportesServicio');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const hoy = new Date().toISOString().slice(0, 10);
    const fechaInicio = req.query.inicio || hoy;
    const fechaFin = req.query.fin || hoy;

    const [resumenCitas, serviciosRealizados] = await Promise.all([
      obtenerResumenCitas(fechaInicio, fechaFin),
      obtenerServiciosRealizados(fechaInicio, fechaFin),
    ]);

    res.render('reportes/index', {
      fechaInicio,
      fechaFin,
      resumenCitas,
      serviciosRealizados,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/bitacora', async (req, res, next) => {
  try {
    const eventos = await obtenerBitacora(100);
    res.render('reportes/bitacora', { eventos });
  } catch (err) {
    next(err);
  }
});

module.exports = router;