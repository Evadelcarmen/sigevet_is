'use strict';
// Modulo clinico. Se monta en /clinica. El expediente es solo para el medico (RN-13);
// la revision de correcciones es solo para Direccion.
const express = require('express');
const c = require('../controladores/clinica/clinicaControlador');
const { requerirRol } = require('../middleware');
const { ROLES } = require('../../config/roles');

const router = express.Router();
const medico = requerirRol(ROLES.MEDICO);
const director = requerirRol(ROLES.DIRECTOR);

// Enlaces del menu lateral: primero se elige al paciente.
const DESTINO_MENU = Object.freeze({ antecedentes: 'resumen', historial: 'historial', consulta: 'consulta', vacunacion: 'vacunacion' });
router.get('/:seccion(antecedentes|historial|consulta|vacunacion)', medico,
  (req, res) => res.redirect(`/clinica/pacientes?destino=${DESTINO_MENU[req.params.seccion]}`));

router.get('/agenda', medico, c.agenda);                                  // UI-17
router.get('/agenda/datos', medico, c.agendaDatos);
router.post('/citas/:idCita/iniciar', medico, c.iniciar);
router.get('/pacientes', medico, c.pacientes);                            // seleccion de paciente
router.get('/pacientes/:idPaciente/resumen', medico, c.resumen);          // UI-18
router.get('/expedientes/:idPaciente', medico, c.historial);              // UI-19
router.get('/pacientes/:idPaciente/consulta', medico, c.formularioConsulta); // UI-20
router.post('/pacientes/:idPaciente/consulta', medico, c.guardarConsulta);
router.get('/consultas/:idConsulta/correccion', medico, c.formularioCorreccion); // UI-21
router.post('/consultas/:idConsulta/correccion', medico, c.guardarCorreccion);
router.get('/pacientes/:idPaciente/vacunacion', medico, c.vacunacion);    // UI-22
router.post('/pacientes/:idPaciente/vacunacion', medico, c.guardarVacuna);
router.get('/correcciones', director, c.revision);                        // UI-25
router.post('/correcciones/:idEnmienda', director, c.dictaminar);

module.exports = router;
