'use strict';
// UI-03: cada rol entra a su propio panel. Las vistas las crea el equipo en vistas/panel/<rol>.ejs
const express = require('express');
const { PANEL_POR_ROL } = require('../../config/roles');
const { renderizar } = require('../middleware/vistas');

const router = express.Router();

router.get('/', (req, res, next) => {
  const u = req.session.usuario;
  renderizar(res, next, `panel/${PANEL_POR_ROL[u.rol]}`, { usuario: u });
});

module.exports = router;
