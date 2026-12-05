'use strict';
// UI-04 Buzon de notificaciones (Recepcionista y Medico veterinario). Se monta en /notificaciones.
const express = require('express');
const { requerirRol } = require('../middleware');
const { ROLES } = require('../../config/roles');
const ctrl = require('../controladores/notificaciones/notificacionesControlador');

const router = express.Router();

// Exclusivo para Recepcionista y Medico veterinario (RNF-10 + RF-46)
router.use(requerirRol(ROLES.RECEPCIONISTA, ROLES.MEDICO));

router.get('/', ctrl.mostrarBuzon);
router.post('/:id/atender', ctrl.marcarAtendida);

module.exports = router;
