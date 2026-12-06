
'use strict';

const express = require('express');
const { body } = require('express-validator');

const personasControlador = require('../controladores/personas/personasControlador');
const { requerirRol, validarCampos } = require('../middleware');
const { ROLES } = require('../../config/roles');

const router = express.Router();

// Permisos para el registro de propietarios y pacientes.
const personalAutorizado = requerirRol(
  ROLES.RECEPCIONISTA,
  ROLES.ADMINISTRADOR
);

// Mostrar el formulario de registro.
router.get(
  '/registro',
  personalAutorizado,
  personasControlador.mostrarRegistro
);

// Validaciones del registro.
const validarRegistro = [
  body('correo')
    .trim()
    .notEmpty().withMessage('El correo electrónico es obligatorio.')
    .isEmail().withMessage('Ingrese un correo electrónico válido.')
    .isLength({ max: 100 }).withMessage('El correo no debe superar los 100 caracteres.'),

  body('nombrecompleto')
    .trim()
    .notEmpty().withMessage('El nombre completo es obligatorio.')
    .isLength({ max: 150 }).withMessage('El nombre no debe superar los 150 caracteres.'),

  body('telefono')
    .trim()
    .notEmpty().withMessage('El teléfono es obligatorio.')
    .isLength({ max: 20 }).withMessage('El teléfono no debe superar los 20 caracteres.'),

  body('domicilio')
    .trim()
    .notEmpty().withMessage('El domicilio es obligatorio.')
    .isLength({ max: 200 }).withMessage('El domicilio no debe superar los 200 caracteres.'),

  body('nombre')
    .trim()
    .notEmpty().withMessage('El nombre de la mascota es obligatorio.')
    .isLength({ max: 50 }).withMessage('El nombre no debe superar los 50 caracteres.'),

  body('especie')
    .trim()
    .notEmpty().withMessage('La especie es obligatoria.')
    .isLength({ max: 50 }).withMessage('La especie no debe superar los 50 caracteres.'),

  body('raza')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 50 }).withMessage('La raza no debe superar los 50 caracteres.'),

  body('sexo')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 15 }).withMessage('El sexo no debe superar los 15 caracteres.'),

  body('fechaNacimiento')
    .optional({ checkFalsy: true })
    .matches(/^\d{2}\/\d{2}\/\d{4}$/)
    .withMessage('La fecha debe tener el formato DD/MM/AAAA.')
    .custom((valor) => {
      const [dia, mes, anio] = valor.split('/').map(Number);
      const fecha = new Date(anio, mes - 1, dia);

      if (
        fecha.getDate() !== dia ||
        fecha.getMonth() !== mes - 1 ||
        fecha.getFullYear() !== anio
      ) {
        throw new Error('Ingrese una fecha de nacimiento válida.');
      }

      return true;
    })
    .customSanitizer((valor) => {
      const [dia, mes, anio] = valor.split('/');
      return `${anio}-${mes}-${dia}`;
    }),
  body('peso')
    .optional({ checkFalsy: true })
    .isDecimal({ decimal_digits: '0,2' })
    .withMessage('Ingrese un peso válido con máximo dos decimales.')
    .custom((valor) => Number(valor) > 0 && Number(valor) <= 999.99)
    .withMessage('El peso debe ser mayor que cero y no superar 999.99 kg.')
];

// Procesar el registro.
router.post(
  '/registro',
  personalAutorizado,
  validarRegistro,
  validarCampos('personas/registro'),
  personasControlador.registrar
);

module.exports = router;
