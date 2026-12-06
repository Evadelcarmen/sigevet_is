'use strict';
// TEMPORAL: cambios de estado que hace el medico. Cuando D publique citas.cambiarEstado(idCita, estado,
// usuario, cx), reemplazar SOLO este archivo por llamadas a esa funcion.
const repo = require('../../datos/repositorios/clinicaRepositorio');

const iniciarAtencion = ({ idCita, idVeterinario }, cx) =>
  repo.cambiarEstadoCita({ idCita, idVeterinario, anterior: 'En espera', nuevo: 'En atención' }, cx);

const finalizar = ({ idCita, idVeterinario }, cx) =>
  repo.cambiarEstadoCita({ idCita, idVeterinario, anterior: 'En atención', nuevo: 'Finalizada' }, cx);

module.exports = { iniciarAtencion, finalizar };
