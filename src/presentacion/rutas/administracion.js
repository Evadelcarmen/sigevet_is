'use strict';
// Rutas de administración. Se monta en /administracion (ver rutas/index.js).
//   UI-28 Registro de cuentas        GET/POST  /cuentas/nueva, /cuentas
//   UI-29 Gestión de cuentas         GET       /cuentas
//   UI-30 Turnos de veterinarios     GET/POST  /turnos
//   UI-31 Ausencias de veterinarios  GET       /ausencias
//   UI-32 Catálogo de servicios      GET/POST  /servicios
//   UI-27 Catálogo de vacunas        GET/POST  /vacunas   (Director y Administrador)
const express = require('express');
const { body, param, validationResult } = require('express-validator');
const c = require('../controladores/administracion/administracionControlador');
const { requerirRol } = require('../middleware');
const { ROLES } = require('../../config/roles');

const router = express.Router();
const soloAdmin = requerirRol(ROLES.ADMINISTRADOR);
const adminODirector = requerirRol(ROLES.ADMINISTRADOR, ROLES.DIRECTOR);

const OBLIGATORIOS = 'Complete todos los campos obligatorios';
const HORARIO = 'Verifique que los horarios sean válidos dentro del turno';
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

// Si hay errores de validación, la misma pantalla se vuelve a mostrar (con sus datos y estado 400).
const validar = (pantalla) => (req, res, next) => {
  const errores = validationResult(req);
  if (errores.isEmpty()) return next();
  const datos = { ...req.body };
  delete datos._csrf;
  return pantalla(req, res, next, { errores: errores.array(), datos }, 400);
};

// Muestra una sola vez el aviso que dejó la acción anterior (ver "recordar" en el controlador).
router.use((req, res, next) => {
  const flash = req.session && req.session.avisoAdmin;
  if (flash) {
    res.locals.aviso = flash.aviso;
    res.locals.error = flash.error;
    delete req.session.avisoAdmin;
  }
  next();
});

router.get('/', (req, res) => res.redirect('/administracion/cuentas'));

// ---- Cuentas del personal (UI-28 y UI-29)
router.get('/cuentas', soloAdmin, c.cuentas);
router.get('/cuentas/nueva', soloAdmin, c.cuentaNueva);
router.post('/cuentas', soloAdmin, [
  body('nombrecompleto').trim().notEmpty().withMessage(OBLIGATORIOS).isLength({ max: 150 }),
  body('correo').trim().notEmpty().withMessage(OBLIGATORIOS).bail()
    .isEmail().withMessage('El formato del correo electrónico no es válido.').isLength({ max: 100 })
    .customSanitizer((v) => v.toLowerCase()),
  body('nombreRol').isIn(Object.values(ROLES)).withMessage(OBLIGATORIOS),
  body('cedula').optional({ checkFalsy: true }).isLength({ max: 30 }),
  body('telefono').optional({ checkFalsy: true }).isLength({ max: 20 }),
  validar(c.cuentaNueva),
], c.crearCuenta);
router.post('/cuentas/:id/estado', soloAdmin, [
  param('id').isInt({ min: 1 }),
  body('Estado').isIn(['0', '1']),
  validar(c.cuentas),
], c.estadoCuenta);

router.post('/cuentas/:id/editar', soloAdmin, [
  param('id').isInt({ min: 1 }),
  body('nombrecompleto').trim().notEmpty().withMessage(OBLIGATORIOS).isLength({ max: 150 }),
  body('nombreRol').isIn(Object.values(ROLES)).withMessage(OBLIGATORIOS),
  body('Estado').isIn(['0', '1']),
  validar(c.cuentas),
], c.editarCuenta);

// ---- Turnos (UI-30) y ausencias (UI-31)
router.get('/turnos', soloAdmin, c.turnos);
router.post('/turnos', soloAdmin, [
  body('idVeterinario').isInt({ min: 1 }).withMessage(OBLIGATORIOS),
  body('DiaSemana').isIn(DIAS).withMessage(OBLIGATORIOS),
  body('HoraInicio').matches(HORA).withMessage(HORARIO),
  body('HoraFin').matches(HORA).withMessage(HORARIO),
  validar(c.turnos),
], c.guardarTurno);
router.get('/ausencias', soloAdmin, c.ausencias);
router.post('/ausencias', soloAdmin, [
  body('idVeterinario').isInt({ min: 1 }).withMessage(OBLIGATORIOS),
  body('Desde').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage(OBLIGATORIOS),
  body('Hasta').optional({ checkFalsy: true }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage(OBLIGATORIOS),
  body('Motivo').optional({ checkFalsy: true }).isLength({ max: 255 }),
  validar(c.ausencias),
], c.registrarAusencia);
router.post('/turnos/:id/ausencia', soloAdmin, [
  param('id').isInt({ min: 1 }),
  body('EstadoAusencia').isIn(['0', '1']),
  validar(c.ausencias),
], c.ausencia);

// ---- Catálogo de servicios (UI-32)
router.get('/servicios', soloAdmin, c.servicios);
router.post('/servicios', soloAdmin, [
  body('idCategoria').isInt({ min: 1 }).withMessage(OBLIGATORIOS),
  body('Nombre').trim().notEmpty().withMessage(OBLIGATORIOS).isLength({ max: 100 }),
  body('DuracionEstimada').isInt({ min: 1 }).withMessage('La duración estimada en minutos debe ser mayor a 0'),
  body('Descripcion').optional({ checkFalsy: true }),
  validar(c.servicios),
], c.guardarServicio);
router.post('/servicios/:id/estado', soloAdmin, [
  param('id').isInt({ min: 1 }),
  body('Activo').isIn(['0', '1']),
  validar(c.servicios),
], c.estadoServicio);

// ---- Catálogo de vacunas (UI-27): lo usan el Director y el Administrador
router.get('/vacunas', adminODirector, c.vacunas);
router.post('/vacunas', adminODirector, [
  body('Nombre').trim().notEmpty().withMessage(OBLIGATORIOS).isLength({ max: 100 }),
  body('EspecieDestinada').trim().notEmpty().withMessage(OBLIGATORIOS).isLength({ max: 50 }),
  body('PeriodoRefuerzoSugerido').optional({ checkFalsy: true }).isLength({ max: 50 }),
  body('DosisSugerida').optional({ checkFalsy: true }).isLength({ max: 50 }),
  body('ViaAdministracion').optional({ checkFalsy: true }).isLength({ max: 50 }),
  validar(c.vacunas),
], c.guardarVacuna);

module.exports = router;
