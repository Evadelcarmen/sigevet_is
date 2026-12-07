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

// Cifras y proximas citas del panel de recepcion (citas de hoy, solicitudes, espera y revisiones).
const DESFASE_MX_MS = 6 * 60 * 60 * 1000;
async function cifrasRecepcion(usuario) {
  const vacio = { citasHoy: 0, solicitudes: 0, enEspera: 0, revisiones: 0, proximas: [] };
  try {
    const citasRepo = require('../../datos/repositorios/citasRepositorio');
    const citasServicio = require('../../logica/citas/citasServicio');
    const hoy = new Date(Date.now() - DESFASE_MX_MS).toISOString().slice(0, 10);
    const [delDia, solicitadas, revisiones] = await Promise.all([
      citasRepo.listar({ fecha: hoy }),
      citasRepo.listar({ estado: citasRepo.ESTADO.SOLICITADA }),
      citasServicio.listarRevisiones(usuario),
    ]);
    const activas = [citasRepo.ESTADO.SOLICITADA, citasRepo.ESTADO.CONFIRMADA, citasRepo.ESTADO.EN_ESPERA];
    return {
      citasHoy: delDia.length,
      solicitudes: solicitadas.length,
      enEspera: delDia.filter((c) => c.Estado === citasRepo.ESTADO.EN_ESPERA).length,
      revisiones: revisiones.length,
      proximas: delDia.filter((c) => activas.includes(c.Estado)).slice(0, 5),
    };
  } catch (_) {
    return vacio;
  }
}

router.get('/', async (req, res, next) => {
  const u = req.session.usuario;
  const datos = { usuario: u };
  if (u.rol === ROLES.MEDICO) datos.cifras = await cifrasMedico(u);
  if (u.rol === ROLES.RECEPCIONISTA) datos.cifras = await cifrasRecepcion(u);
  renderizar(res, next, `panel/${PANEL_POR_ROL[u.rol]}`, datos);
});

module.exports = router;
