
'use strict';

const express = require('express');
const {
  requerirRol,
  requerirDuenoPaciente
} = require('../middleware');

const { ROLES } = require('../../config/roles');

const {
  mostrarPaciente,
  mostrarPropietario
} = require('../controladores/personas/personasControlador');

const router = express.Router();

// Consulta de pacientes.
router.get(
  '/paciente/:idPaciente',
  requerirRol(
    ROLES.RECEPCIONISTA,
    ROLES.ADMINISTRADOR,
    ROLES.MEDICO,
    ROLES.DIRECTOR,
    ROLES.ASISTENTE,
    ROLES.PROPIETARIO
  ),
  requerirDuenoPaciente(),
  mostrarPaciente
);

// Consulta de propietarios: solamente personal autorizado.
router.get(
  '/propietario/:idPropietario',
  requerirRol(
    ROLES.RECEPCIONISTA,
    ROLES.ADMINISTRADOR
  ),
  mostrarPropietario
);

module.exports = router;
