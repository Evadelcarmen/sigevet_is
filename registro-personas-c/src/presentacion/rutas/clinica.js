
'use strict';

// Modulo clinico. Se monta en /clinica.
// El expediente es para personal medico autorizado;
// la revision de correcciones es exclusiva de Direccion.

const express = require('express');
const { param, validationResult } = require('express-validator');

const c = require('../controladores/clinica/clinicaControlador');
const fusionControlador = require('../controladores/clinica/fusionExpedientesControlador');

const { requerirRol } = require('../middleware');
const { ROLES } = require('../../config/roles');

const router = express.Router();

const medico = requerirRol(ROLES.MEDICO);
const director = requerirRol(ROLES.DIRECTOR);

// Enlaces del menu lateral: primero se elige al paciente.
const DESTINO_MENU = Object.freeze({
  antecedentes: 'resumen',
  historial: 'historial',
  consulta: 'consulta',
  vacunacion: 'vacunacion'
});

router.get(
  '/:seccion(antecedentes|historial|consulta|vacunacion)',
  medico,
  (req, res) => res.redirect(`/clinica/pacientes?destino=${DESTINO_MENU[req.params.seccion]}`)
);

// UI-17: agenda del veterinario.
router.get('/agenda', medico, c.agenda);
router.get('/agenda/datos', medico, c.agendaDatos);
router.post('/citas/:idCita/iniciar', medico, c.iniciar);

// Seleccion y resumen de pacientes.
router.get('/pacientes', medico, c.pacientes);
router.get('/pacientes/:idPaciente/resumen', medico, c.resumen);

// UI-19: historial clinico de E.
router.get('/expedientes/:idPaciente', medico, c.historial);


// UI-15: consulta del expediente clínico.
router.get(
  '/expedientes/:idPropietario/:idPaciente',
  medico,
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

// UI-20: registro de consultas.
router.get('/pacientes/:idPaciente/consulta', medico, c.formularioConsulta);
router.post('/pacientes/:idPaciente/consulta', medico, c.guardarConsulta);

// UI-21: correcciones de notas clinicas.
router.get('/consultas/:idConsulta/correccion', medico, c.formularioCorreccion);
router.post('/consultas/:idConsulta/correccion', medico, c.guardarCorreccion);

// UI-22: vacunacion.
router.get('/pacientes/:idPaciente/vacunacion', medico, c.vacunacion);
router.post('/pacientes/:idPaciente/vacunacion', medico, c.guardarVacuna);

// UI-25: revision de correcciones por Direccion.
router.get('/correcciones', director, c.revision);
router.post('/correcciones/:idEnmienda', director, c.dictaminar);

module.exports = router;
