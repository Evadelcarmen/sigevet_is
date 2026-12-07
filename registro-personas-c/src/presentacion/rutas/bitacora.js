'use strict';
// UI-26 Consulta de bitacora (Direccion y Administrador). Se monta en /bitacora. Solo lectura.
const express = require('express');
const bitacora = require('../../logica/seguridad/bitacoraServicio');
const { requerirRol } = require('../middleware');
const { renderizar } = require('../middleware/vistas');
const { ROLES } = require('../../config/roles');

const router = express.Router();

router.get('/', requerirRol(ROLES.DIRECTOR, ROLES.ADMINISTRADOR), async (req, res, next) => {
  try {
    const { usuario, inicio, fin, tipo } = req.query;
    const [eventos, tipos] = await Promise.all([
      bitacora.consultar({ idUsuario: Number(usuario) || undefined, desde: inicio, hasta: fin, tipoEvento: tipo, limite: 100 }),
      bitacora.tipos(),
    ]);
    renderizar(res, next, 'reportes/bitacora', {
      eventos,
      tipos,
      filtros: { usuario, inicio, fin, tipo },
      rutaActiva: 'bitacora',
      tituloPagina: 'BITÁCORA DE AUDITORÍA',
    });
  } catch (err) { next(err); }
});

module.exports = router;