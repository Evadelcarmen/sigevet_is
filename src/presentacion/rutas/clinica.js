
'use strict';

const express = require('express');
const { param, validationResult } = require('express-validator');

const fusionControlador = require('../controladores/clinica/fusionExpedientesControlador');
const { requerirRol } = require('../middleware');
const { ROLES } = require('../../config/roles');

const router = express.Router();

// Consultar el expediente de un paciente.
router.get(
  '/expedientes/:idPropietario/:idPaciente',
  [
    param('idPropietario')
      .isInt({ min: 1 })
      .withMessage('El identificador del propietario no es válido.'),

    param('idPaciente')
      .isInt({ min: 1 })
      .withMessage('El identificador del paciente no es válido.')
  ],
  (req, res, next) => {
    const errores = validationResult(req);

    if (!errores.isEmpty()) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Los identificadores proporcionados no son válidos.',
        errores: errores.array().map(error => error.msg)
      });
    }

    return next();
  },
  fusionControlador.consultarExpediente
);

module.exports = router;
