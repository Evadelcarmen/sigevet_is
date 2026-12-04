'use strict';
const { validationResult } = require('express-validator');
const { pool } = require('../../datos/conexion');

// 1. Verifica sesión activa en el servidor
function requerirSesion(req, res, next) {
  if (!req.session || !req.session.usuario) {
    return res.status(401).redirect('/iniciar-sesion');
  }
  res.locals.usuario = req.session.usuario;
  next();
}

// 2. Verifica permisos por rol en el servidor (RNF-10)
function requerirRol(...rolesPermitidos) {
  return (req, res, next) => {
    const usuario = req.session && req.session.usuario;
    if (!usuario) return res.status(401).redirect('/iniciar-sesion');

    if (!rolesPermitidos.includes(usuario.rol)) {
      return res.status(403).render('parciales/error', {
        titulo: 'Acceso denegado',
        mensaje: 'No tienes permisos para acceder a esta sección.',
      });
    }
    next();
  };
}

// 3. Verifica titularidad del Propietario (RNF-11: solo ve sus mascotas/citas)
function requerirDuenoPaciente(paramId = 'idPaciente') {
  return async (req, res, next) => {
    try {
      const usuario = req.session.usuario;
      if (usuario.rol !== 'Propietario') return next(); // Personal interno pasa

      const idPaciente = req.params[paramId] || req.body[paramId];
      const [filas] = await pool.query(
        `SELECT p.idPaciente
         FROM Paciente p
         INNER JOIN Propietario pr ON p.idPropietario = pr.idPropietario
         WHERE p.idPaciente = :idPaciente AND pr.idUsuario = :idUsuario`,
        { idPaciente, idUsuario: usuario.idUsuario }
      );

      if (filas.length === 0) {
        return res.status(403).render('parciales/error', {
          titulo: 'Acceso no autorizado',
          mensaje: 'No se encontró el paciente o no pertenece a tu cuenta.',
        });
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

// 4. Valida entradas con express-validator (RNF-27)
function validarCampos(vistaError) {
  return (req, res, next) => {
    const errores = validationResult(req);
    if (!errores.isEmpty()) {
      return res.status(400).render(vistaError, {
        errores: errores.array(),
        datos: req.body,
      });
    }
    next();
  };
}

module.exports = {
  requerirSesion,
  requerirRol,
  requerirDuenoPaciente,
  validarCampos,
};