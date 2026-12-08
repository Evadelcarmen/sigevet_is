
'use strict';

const express = require('express');
const { body, query } = require('express-validator');

const personasControlador = require('../controladores/personas/personasControlador');
const propietarioControlador = require('../controladores/personas/propietarioControlador');

const { requerirRol, validarCampos } = require('../middleware');
const { ROLES } = require('../../config/roles');

const router = express.Router();

// =====================================================
// ACCESO DEL PERSONAL
// =====================================================

const personalAutorizado = requerirRol(
  ROLES.RECEPCIONISTA,
  ROLES.ADMINISTRADOR
);

// =====================================================
// UI-05: REGISTRO DE PROPIETARIO Y PACIENTE
// =====================================================

router.get(
  '/registro',
  personalAutorizado,
  personasControlador.mostrarRegistro
);

router.post(
  '/registro',
  personalAutorizado,
  [
    body('nombrecompleto')
      .trim()
      .notEmpty()
      .withMessage('El nombre del propietario es obligatorio.')
      .isLength({ max: 150 }),

    body('correo')
      .trim()
      .notEmpty()
      .withMessage('El correo es obligatorio.')
      .isEmail()
      .withMessage('Ingresa un correo válido.')
      .normalizeEmail()
      .isLength({ max: 100 }),

    body('telefono')
      .trim()
      .notEmpty()
      .withMessage('El teléfono es obligatorio.')
      .isLength({ max: 20 }),

    body('domicilio')
      .trim()
      .notEmpty()
      .withMessage('El domicilio es obligatorio.')
      .isLength({ max: 200 }),

    body('nombre')
      .trim()
      .notEmpty()
      .withMessage('El nombre de la mascota es obligatorio.')
      .isLength({ max: 50 }),

    body('especie')
      .trim()
      .notEmpty()
      .withMessage('La especie es obligatoria.')
      .isLength({ max: 50 }),

    body('raza')
      .optional({ checkFalsy: true })
      .trim()
      .isLength({ max: 50 }),

    body('sexo')
      .optional({ checkFalsy: true })
      .trim()
      .isLength({ max: 15 }),

    body('fechaNacimiento')
      .optional({ checkFalsy: true })
      .trim()
      .customSanitizer((v) => {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
        return m ? `${m[3]}/${m[2]}/${m[1]}` : v;
      })
      .matches(/^\d{2}\/\d{2}\/\d{4}$/)
      .withMessage('La fecha debe tener el formato DD/MM/AAAA.'),

    body('peso')
      .optional({ checkFalsy: true })
      .isFloat({ min: 0.01, max: 999.99 })
      .withMessage('El peso debe estar entre 0.01 y 999.99.')
  ],
  validarCampos('personas/registro'),
  personasControlador.registrar
);

router.post(
  '/registro/duplicados',
  personalAutorizado,
  personasControlador.detectarDuplicados
);

// =====================================================
// UI-06: BÚSQUEDA DE PROPIETARIOS Y PACIENTES
// =====================================================

router.get(
  '/busqueda',
  personalAutorizado,
  personasControlador.mostrarBusqueda
);

router.get(
  '/busqueda/resultados',
  personalAutorizado,
  [
    query('busqueda').optional().trim().isLength({ max: 100 }),
    query('nombrePropietario').optional().trim().isLength({ max: 150 }),
    query('correo').optional().trim().isLength({ max: 100 }),
    query('telefono').optional().trim().isLength({ max: 20 }),
    query('nombrePaciente').optional().trim().isLength({ max: 50 }),
    query('especie').optional().trim().isLength({ max: 50 }),
    query('raza').optional().trim().isLength({ max: 50 })
  ],
  validarCampos('personas/busqueda'),
  personasControlador.buscar
);

// =====================================================
// UI-08: CAMBIO DE TITULARIDAD
// =====================================================

router.get(
  '/titularidad',
  personalAutorizado,
  personasControlador.mostrarCambioTitularidad
);

router.get(
  '/titularidad/buscar',
  personalAutorizado,
  [
    query('busqueda')
      .optional()
      .trim()
      .isLength({ max: 100 })
      .withMessage('La búsqueda no debe superar los 100 caracteres.')
  ],
  validarCampos('personas/cambio-titularidad'),
  personasControlador.buscarDatosTitularidad
);

router.post(
  '/titularidad',
  personalAutorizado,
  personasControlador.cambiarTitularidad
);

// =====================================================
// UI-07: EDICIÓN DE DATOS
// =====================================================

router.get(
  '/editar/:idPaciente',
  personalAutorizado,
  personasControlador.mostrarEdicion
);

router.post(
  '/editar/:idPaciente',
  personalAutorizado,
  personasControlador.actualizarDatos
);

// =====================================================
// PORTAL DEL PROPIETARIO: MIS DATOS
// =====================================================

const soloPropietario = requerirRol(ROLES.PROPIETARIO);

router.get(
  '/mis-datos',
  soloPropietario,
  propietarioControlador.mostrarMisDatos
);

router.post(
  '/mis-datos',
  soloPropietario,
  propietarioControlador.actualizarMisDatos
);

module.exports = router;
