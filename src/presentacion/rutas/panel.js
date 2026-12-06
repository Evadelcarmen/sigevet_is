'use strict';
// UI-03: cada rol entra a su propio panel. Las vistas las crea el equipo en vistas/panel/<rol>.ejs
const express = require('express');
const { ROLES, PANEL_POR_ROL } = require('../../config/roles');
const { renderizar } = require('../middleware/vistas');

const router = express.Router();

// Cifras del panel del medico: citas de hoy, pacientes en espera y consulta en curso.
async function cifrasMedico(usuario) {
  try {
    const { agenda } = require('../../logica/clinica/clinicaServicio');
    const { citas, enEspera } = await agenda(usuario);
    return {
      citasHoy: citas.length,
      enEspera: enEspera.length,
      enCurso: citas.filter((c) => c.Estado === 'En atención').length,
    };
  } catch (_) {
    return { citasHoy: 0, enEspera: 0, enCurso: 0 };
  }
}

router.get('/', async (req, res, next) => {
  const u = req.session.usuario;
  const datos = { usuario: u };
  if (u.rol === ROLES.MEDICO) datos.cifras = await cifrasMedico(u);
  renderizar(res, next, `panel/${PANEL_POR_ROL[u.rol]}`, datos);
});

module.exports = router;
