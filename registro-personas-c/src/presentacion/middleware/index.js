'use strict';
// Patron Interceptor: toda peticion pasa por estas funciones ANTES de llegar al controlador.
const { validationResult } = require('express-validator');
const seguridad = require('../../logica/seguridad/seguridadServicio');
const bitacora = require('../../logica/seguridad/bitacoraServicio');
const { renderizar, mostrarError } = require('./vistas');
const MENSAJES = require('../../config/mensajes');
const { ROLES } = require('../../config/roles');

// Campos que nunca se devuelven a la vista cuando hay un error (las contraseñas no se reenvian).
const CAMPOS_SECRETOS = ['contrasena', 'confirmar', 'nuevaContrasena', 'confirmarContrasena', '_csrf'];

function registrarDenegado(req, detalle) {
  const u = req.session && req.session.usuario;
  if (!u) return Promise.resolve();
  return bitacora.registrarSinFallar({
    idUsuario: u.idUsuario,
    tipoEvento: bitacora.EVENTO.ACCESO_DENEGADO,
    entidadAfectada: 'Ruta',
    descripcion: `${detalle}: ${req.method} ${String(req.originalUrl).slice(0, 150)} (rol ${u.rol})`,
  });
}

// 1. Sesion activa (RNF-09). Si la cuenta tiene contraseña temporal (RNF-07), no deja pasar a ninguna
//    seccion hasta que la persona la cambie en /cambiar-contrasena.
function requerirSesion(req, res, next) {
  if (!req.session || !req.session.usuario) return res.redirect('/iniciar-sesion');
  if (req.session.cambioObligatorio) return res.redirect('/cambiar-contrasena');
  res.locals.usuario = req.session.usuario;
  next();
}

// 2. Rol permitido, validado en el servidor (RNF-10). Usar las constantes de config/roles.js:
//    requerirRol(ROLES.DIRECTOR, ROLES.ADMINISTRADOR)
function requerirRol(...rolesPermitidos) {
  const validos = new Set(Object.values(ROLES));
  rolesPermitidos.forEach((r) => {
    if (!validos.has(r)) throw new Error(`Rol desconocido en requerirRol: "${r}". Usa ROLES de config/roles.js`);
  });
  return async (req, res, next) => {
    const u = req.session && req.session.usuario;
    if (!u) return res.redirect('/iniciar-sesion');
    if (req.session.cambioObligatorio) return res.redirect('/cambiar-contrasena');
    if (!rolesPermitidos.includes(u.rol)) {
      await registrarDenegado(req, 'Rol sin permiso');
      return mostrarError(res, next, 403, 'Acceso denegado', MENSAJES.ACCESO_DENEGADO);
    }
    next();
  };
}

// 3. Titularidad (RNF-11): un Propietario solo accede a sus mascotas y citas. El personal interno pasa.
function crearVerificadorDueno(nombreParametro, consulta) {
  return async (req, res, next) => {
    try {
      const u = req.session && req.session.usuario;
      if (!u) return res.redirect('/iniciar-sesion');
      if (u.rol !== ROLES.PROPIETARIO) return next();

      const bruto = (req.params && req.params[nombreParametro]) || (req.body && req.body[nombreParametro]);
      const id = Number(bruto);
      if (!Number.isInteger(id) || id <= 0 || !(await consulta(u.idUsuario, id))) {
        await registrarDenegado(req, 'Recurso ajeno');
        return mostrarError(res, next, 403, 'Acceso denegado', MENSAJES.ACCESO_DENEGADO);
      }
      next();
    } catch (err) { next(err); }
  };
}
const requerirDuenoPaciente = (param = 'idPaciente') => crearVerificadorDueno(param, seguridad.esDuenoDePaciente);
const requerirDuenoCita = (param = 'idCita') => crearVerificadorDueno(param, seguridad.esDuenoDeCita);

// 4. Validacion con express-validator (RNF-27). Devuelve los errores a la vista sin reenviar contraseñas.
function validarCampos(vistaError) {
  return (req, res, next) => {
    const errores = validationResult(req);
    if (errores.isEmpty()) return next();
    const datos = { ...req.body };
    CAMPOS_SECRETOS.forEach((c) => delete datos[c]);
    return renderizar(res, next, vistaError, { errores: errores.array(), datos, aviso: null }, 400);
  };
}

module.exports = { requerirSesion, requerirRol, requerirDuenoPaciente, requerirDuenoCita, validarCampos };
