'use strict';
const express = require('express');
const { body } = require('express-validator');
const { autenticarUsuario, registrarBitacora } = require('../../logica/seguridad/seguridadServicio');
const { validarCampos } = require('../middleware');

const router = express.Router();

router.get('/iniciar-sesion', (req, res) => {
  if (req.session && req.session.usuario) return res.redirect('/panel');
  res.render('seguridad/login', { errores: [], datos: {} });
});

router.post(
  '/iniciar-sesion',
  [
    body('correo').isEmail().withMessage('Ingresa un correo electrónico válido.').normalizeEmail(),
    body('contrasena').notEmpty().withMessage('Ingresa tu contraseña.'),
    validarCampos('seguridad/login'),
  ],
  async (req, res, next) => {
    try {
      const { correo, contrasena } = req.body;
      const usuario = await autenticarUsuario(correo, contrasena);

      if (!usuario) {
        return res.status(401).render('seguridad/login', {
          errores: [{ msg: 'Credenciales incorrectas o cuenta inactiva.' }],
          datos: { correo },
        });
      }

      req.session.usuario = usuario;

      await registrarBitacora({
        idUsuario: usuario.idUsuario,
        tipoEvento: 'INICIO_SESION',
        entidadAfectada: 'Usuario',
        descripcion: `Inicio de sesión exitoso (${usuario.rol})`,
      });

      res.redirect('/panel');
    } catch (err) {
      next(err);
    }
  }
);

router.post('/cerrar-sesion', async (req, res) => {
  const usuario = req.session && req.session.usuario;
  if (usuario) {
    await registrarBitacora({
      idUsuario: usuario.idUsuario,
      tipoEvento: 'CIERRE_SESION',
      entidadAfectada: 'Usuario',
      descripcion: 'Cierre de sesión manual',
    }).catch(() => {});
  }
  req.session.destroy(() => {
    res.clearCookie('sigevet.sid');
    res.redirect('/iniciar-sesion');
  });
});

module.exports = router;