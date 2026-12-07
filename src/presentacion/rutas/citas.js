
'use strict';

const express = require('express');
const { body, query } = require('express-validator');

const citasControlador = require('../controladores/citas/citasPropietarioControlador');
const { requerirRol, validarCampos } = require('../middleware');
const { ROLES } = require('../../config/roles');

const router = express.Router();

const soloPropietario = requerirRol(ROLES.PROPIETARIO);

const validacionesCita = [
  body('idPaciente').isInt({ min: 1 })
    .withMessage('Selecciona una mascota válida.'),
  body('idServicio').isInt({ min: 1 })
    .withMessage('Selecciona un servicio válido.'),
  body('idVeterinario')
    .custom(valor =>
      valor === '' ||
      String(valor).toLowerCase() === 'cualquiera' ||
      /^\d+$/.test(String(valor))
    )
    .withMessage('Selecciona un veterinario válido.'),
  body('fecha').trim().matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage('Selecciona una fecha válida.'),
  body('hora').trim().matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
    .withMessage('Selecciona una hora válida.'),
  body('motivo').trim().notEmpty()
    .withMessage('El motivo de la cita es obligatorio.')
    .isLength({ max: 255 })
    .withMessage('El motivo no debe superar los 255 caracteres.')
];

// Consultar las citas propias.
router.get(
  '/mis-citas',
  soloPropietario,
  citasControlador.mostrarMisCitas
);

// Consultar horarios disponibles.
router.get(
  '/horarios-disponibles',
  soloPropietario,
  [
    query('fecha').trim().matches(/^\d{4}-\d{2}-\d{2}$/),
    query('idServicio').isInt({ min: 1 })
  ],
  validarCampos('citas/solicitar'),
  citasControlador.consultarHorarios
);

// Mostrar el formulario de solicitud.
router.get(
  '/solicitar',
  soloPropietario,
  citasControlador.mostrarSolicitud
);

// Registrar una solicitud de cita.
router.post(
  '/solicitar',
  soloPropietario,
  validacionesCita,
  validarCampos('citas/solicitar'),
  citasControlador.solicitar
);

// Mostrar el formulario para modificar una cita.
router.get(
  '/:idCita/modificar',
  soloPropietario,
  citasControlador.mostrarModificacion
);

// Guardar los cambios de una cita.
router.post(
  '/:idCita/modificar',
  soloPropietario,
  validacionesCita,
  validarCampos('citas/solicitar'),
  citasControlador.modificar
);

// Cancelar una cita.
router.post(
  '/:idCita/cancelar',
  soloPropietario,
  citasControlador.cancelar
);

module.exports = router;
