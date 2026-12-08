
'use strict';

const { ejecutar } = require('../../datos/unidadDeTrabajo');
const propietarioRepositorio = require('../../datos/repositorios/propietarioRepositorio');
const { ROLES } = require('../../config/roles');

function validarPropietario(actor) {
  if (
    !actor ||
    !Number.isInteger(Number(actor.idUsuario)) ||
    Number(actor.idUsuario) <= 0 ||
    actor.rol !== ROLES.PROPIETARIO
  ) {
    const error = new Error('No tienes autorización para realizar esta operación.');
    error.status = 403;
    throw error;
  }

  return Number(actor.idUsuario);
}

async function obtenerMisDatos(actor) {
  const idUsuario = validarPropietario(actor);

  const datos = await propietarioRepositorio.obtenerDatosPropietario(idUsuario);

  if (!datos) {
    const error = new Error('No se encontraron los datos de tu cuenta de propietario.');
    error.status = 404;
    throw error;
  }

  const mascotas = await propietarioRepositorio.listarMascotas(idUsuario);

  return { datos, mascotas };
}

async function actualizarMisDatos(actor, entrada) {
  const idUsuario = validarPropietario(actor);

  const datos = {
    nombrecompleto: String(entrada.nombrecompleto || '').trim(),
    correo: String(entrada.correo || '').trim().toLowerCase(),
    telefono: String(entrada.telefono || '').trim(),
    domicilio: String(entrada.domicilio || '').trim()
  };

  if (!datos.nombrecompleto || datos.nombrecompleto.length > 150) {
    const error = new Error('Ingresa un nombre válido de máximo 150 caracteres.');
    error.status = 400;
    throw error;
  }

  if (
    !datos.correo ||
    datos.correo.length > 100 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.correo)
  ) {
    const error = new Error('Ingresa un correo electrónico válido.');
    error.status = 400;
    throw error;
  }

  if (!datos.telefono || datos.telefono.length > 20) {
    const error = new Error('Ingresa un teléfono válido de máximo 20 caracteres.');
    error.status = 400;
    throw error;
  }

  if (!datos.domicilio || datos.domicilio.length > 200) {
    const error = new Error('Ingresa un domicilio válido de máximo 200 caracteres.');
    error.status = 400;
    throw error;
  }

  try {
    await ejecutar(async (cx) => {
      const actual = await propietarioRepositorio.obtenerDatosPropietario(idUsuario, cx);

      if (!actual) {
        const error = new Error('No se encontraron los datos de tu cuenta.');
        error.status = 404;
        throw error;
      }

      await propietarioRepositorio.actualizarDatosPropietario(
        idUsuario,
        datos,
        cx
      );
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      const duplicado = new Error('Ese correo electrónico ya está registrado.');
      duplicado.status = 409;
      throw duplicado;
    }

    throw error;
  }

  return { mensaje: 'Tus datos se actualizaron correctamente.' };
}

module.exports = {
  obtenerMisDatos,
  actualizarMisDatos
};
