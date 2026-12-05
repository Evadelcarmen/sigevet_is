'use strict';
// UI-01 Inicio de sesion, cierre de sesion y UI-02 Recuperacion de contraseña.
const express = require('express');
const { body } = require('express-validator');
const seguridad = require('../../logica/seguridad/seguridadServicio');
const bitacora = require('../../logica/seguridad/bitacoraServicio');
const tokens = require('../../logica/seguridad/tokenServicio');
const credenciales = require('../../logica/seguridad/credencialesServicio');
const usuarios = require('../../datos/repositorios/usuarioRepositorio');
const { enviarCorreo } = require('../../logica/adaptadores/correoAdaptador');
const { validarCampos } = require('../middleware');
const { renderizar } = require('../middleware/vistas');
const MSG = require('../../config/mensajes');
const config = require('../../config');

const router = express.Router();

const regenerar = (req) => new Promise((ok, mal) => req.session.regenerate((e) => (e ? mal(e) : ok())));
const guardar = (req) => new Promise((ok, mal) => req.session.save((e) => (e ? mal(e) : ok())));
const destruir = (req) => new Promise((ok) => req.session.destroy(() => ok()));

// ---------- UI-01 ----------
router.get('/', (req, res) => res.redirect(req.session && req.session.usuario ? '/panel' : '/iniciar-sesion'));

router.get('/iniciar-sesion', (req, res, next) => {
  if (req.session && req.session.usuario) return res.redirect('/panel');
  renderizar(res, next, 'seguridad/login', {
    errores: [], datos: {}, aviso: req.query.cerrada ? MSG.SESION_CERRADA : null,
  });
});

router.post('/iniciar-sesion', [
  // Se usa trim + minusculas y NO normalizeEmail(): ese metodo quita los puntos de los correos de Gmail
  // y el correo ya no coincidiria con el que se guardo al registrar la cuenta.
  body('correo').trim().notEmpty().withMessage(MSG.LOGIN_VACIO).bail()
    .isEmail().withMessage(MSG.LOGIN_CORREO_INVALIDO).customSanitizer((v) => v.toLowerCase()),
  body('contrasena').notEmpty().withMessage(MSG.LOGIN_VACIO),
  validarCampos('seguridad/login'),
], async (req, res, next) => {
  try {
    const { correo, contrasena } = req.body;
    const r = await seguridad.autenticar(correo, contrasena);

    if (!r.ok) {
      const texto = { inactiva: MSG.LOGIN_INACTIVA, bloqueada: MSG.LOGIN_BLOQUEADA }[r.motivo] || MSG.LOGIN_CREDENCIALES;
      return renderizar(res, next, 'seguridad/login',
        { errores: [{ msg: texto }], datos: { correo }, aviso: null }, r.motivo === 'bloqueada' ? 429 : 401);
    }

    await regenerar(req);              // sesion nueva tras autenticar: evita la fijacion de sesion
    req.session.usuario = r.usuario;
    req.session.cambioObligatorio = r.cambioObligatorio === true; // contraseña temporal (RNF-07)
    await guardar(req);
    await bitacora.registrarSinFallar({
      idUsuario: r.usuario.idUsuario, tipoEvento: bitacora.EVENTO.INICIO_SESION,
      entidadAfectada: 'Usuario', descripcion: `Inicio de sesión exitoso (${r.usuario.rol})`,
    });
    res.redirect(r.cambioObligatorio ? '/cambiar-contrasena' : '/panel');
  } catch (err) { next(err); }
});

// ---------- UI-02 Cambio obligatorio de contraseña (primer ingreso con contraseña temporal) ----------
// Tambien sirve para que cualquier persona con sesion cambie su contraseña. No usa requerirSesion porque
// ese filtro la mandaria de regreso aqui: se revisa la sesion directamente.
const conSesion = (req, res, next) => {
  if (!req.session || !req.session.usuario) return res.redirect('/iniciar-sesion');
  res.locals.obligatorio = !!req.session.cambioObligatorio; // la vista lo usa tambien cuando validarCampos devuelve errores
  next();
};

router.get('/cambiar-contrasena', conSesion, (req, res, next) =>
  renderizar(res, next, 'seguridad/cambiar', { errores: [], obligatorio: !!req.session.cambioObligatorio, aviso: null }));

router.post('/cambiar-contrasena', conSesion, [
  body('nuevaContrasena').isLength({ min: seguridad.LONGITUD_MINIMA }).withMessage(MSG.CONTRASENA_CORTA),
  body('confirmarContrasena').custom((v, { req }) => v === req.body.nuevaContrasena).withMessage(MSG.CONTRASENAS_DISTINTAS),
  validarCampos('seguridad/cambiar'),
], async (req, res, next) => {
  try {
    const r = await credenciales.cambiarContrasena(req.session.usuario.idUsuario, req.body.nuevaContrasena);
    if (!r.ok) {
      const msg = r.motivo === 'igual' ? MSG.CONTRASENA_IGUAL : MSG.CONTRASENA_CORTA;
      return renderizar(res, next, 'seguridad/cambiar',
        { errores: [{ msg }], obligatorio: !!req.session.cambioObligatorio, aviso: null }, 400);
    }
    req.session.cambioObligatorio = false;
    await guardar(req);
    res.redirect('/panel');
  } catch (err) { next(err); }
});

router.post('/cerrar-sesion', async (req, res, next) => {
  try {
    const u = req.session && req.session.usuario;
    if (u) {
      await bitacora.registrarSinFallar({
        idUsuario: u.idUsuario, tipoEvento: bitacora.EVENTO.CIERRE_SESION,
        entidadAfectada: 'Usuario', descripcion: 'Cierre de sesión',
      });
    }
    await destruir(req);
    res.clearCookie('sigevet.sid');
    res.redirect('/iniciar-sesion?cerrada=1');
  } catch (err) { next(err); }
});

// ---------- UI-02 Paso 1: solicitar enlace ----------
router.get('/recuperar', (req, res, next) =>
  renderizar(res, next, 'seguridad/recuperar', { errores: [], datos: {}, aviso: null }));

router.post('/recuperar', [
  body('correo').trim().notEmpty().withMessage(MSG.LOGIN_VACIO).bail()
    .isEmail().withMessage(MSG.LOGIN_CORREO_INVALIDO).customSanitizer((v) => v.toLowerCase()),
  validarCampos('seguridad/recuperar'),
], async (req, res, next) => {
  try {
    const u = await usuarios.buscarPorCorreo(req.body.correo);
    if (u && u.Estado) {
      const enlace = `${config.urlBase}/restablecer/${tokens.crearToken(u)}`;
      const texto = `Hola ${u.nombrecompleto}:\n\nPara establecer una nueva contraseña entra a este enlace (vale 60 minutos y se usa una sola vez):\n${enlace}\n\nSi no lo solicitaste, ignora este mensaje.`;
      // Sin await: la respuesta no debe tardar mas ni menos si el correo existe (no revelar cuentas).
      enviarCorreo({ para: u.correo, asunto: 'SIGEVET - Recuperación de contraseña', texto })
        .catch((e) => console.error('[Recuperación] No se pudo enviar el correo:', e.message));
      bitacora.registrarSinFallar({
        idUsuario: u.idUsuario, tipoEvento: bitacora.EVENTO.RECUPERACION_SOLICITADA,
        entidadAfectada: 'Usuario', descripcion: 'Se solicitó un enlace de recuperación de contraseña',
      });
    }
    // Mismo mensaje exista o no el correo (RNF-07)
    renderizar(res, next, 'seguridad/recuperar', { errores: [], datos: {}, aviso: MSG.RECUPERACION_ENVIADA });
  } catch (err) { next(err); }
});

// ---------- UI-02 Paso 2: nueva contraseña ----------
router.get('/restablecer/:token', async (req, res, next) => {
  try {
    const u = await tokens.verificarToken(req.params.token);
    if (!u) return renderizar(res, next, 'seguridad/recuperar', { errores: [{ msg: MSG.ENLACE_INVALIDO }], datos: {}, aviso: null }, 400);
    renderizar(res, next, 'seguridad/restablecer', { errores: [], token: req.params.token, aviso: null });
  } catch (err) { next(err); }
});

router.post('/restablecer/:token', [
  body('nuevaContrasena').isLength({ min: seguridad.LONGITUD_MINIMA }).withMessage(MSG.CONTRASENA_CORTA),
  body('confirmarContrasena').custom((v, { req }) => v === req.body.nuevaContrasena).withMessage(MSG.CONTRASENAS_DISTINTAS),
  (req, res, next) => { req.body.token = req.params.token; next(); },
  validarCampos('seguridad/restablecer'),
], async (req, res, next) => {
  try {
    const u = await tokens.verificarToken(req.params.token);
    if (!u) return renderizar(res, next, 'seguridad/recuperar', { errores: [{ msg: MSG.ENLACE_INVALIDO }], datos: {}, aviso: null }, 400);

    await usuarios.actualizarContrasena(u.idUsuario, await seguridad.cifrarContrasena(req.body.nuevaContrasena));
    await bitacora.registrarSinFallar({
      idUsuario: u.idUsuario, tipoEvento: bitacora.EVENTO.CAMBIO_CONTRASENA,
      entidadAfectada: 'Usuario', descripcion: 'Contraseña restablecida con enlace de recuperación',
    });
    seguridad.reiniciarIntentos(); // por si la cuenta estaba bloqueada
    renderizar(res, next, 'seguridad/login', { errores: [], datos: {}, aviso: MSG.CONTRASENA_ACTUALIZADA });
  } catch (err) { next(err); }
});

module.exports = router;
