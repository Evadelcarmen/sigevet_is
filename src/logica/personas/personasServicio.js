
'use strict';

const { ejecutar } = require('../../datos/unidadDeTrabajo');
const personas = require('../../datos/repositorios/personasRepositorio');
const credencialesServicio = require('../seguridad/credencialesServicio');
const { ROLES } = require('../../config/roles');

function crearError(mensaje, status = 400) {
  const error = new Error(mensaje);
  error.status = status;
  return error;
}

async function registrarPropietarioYPaciente(datos, actor) {
  if (!actor || !actor.idUsuario) {
    throw crearError('Se requiere una sesión válida para registrar al propietario.', 401);
  }

  return ejecutar(async (cx) => {
    // 1. Crear la cuenta del propietario.
    const cuenta = await credencialesServicio.crearCuentaConTemporal({
      nombreRol: ROLES.PROPIETARIO,
      correo: datos.correo,
      nombrecompleto: datos.nombrecompleto,
      actor
    }, cx);

    // 2. Registrar los datos del propietario.
    const idPropietario = await personas.crearPropietario({
      idUsuario: cuenta.idUsuario,
      telefono: datos.telefono,
      domicilio: datos.domicilio
    }, cx);

    // 3. Registrar su mascota.
    const idPaciente = await personas.crearPaciente({
      idPropietario,
      nombre: datos.nombre,
      especie: datos.especie,
      raza: datos.raza || null,
      sexo: datos.sexo || null,
      fechaNacimiento: datos.fechaNacimiento || null,
      peso: datos.peso ?? null
    }, cx);

    // 4. Crear el expediente clínico inicial.
    const idExpediente = await personas.crearExpediente(idPaciente, cx);

    return {
      idUsuario: cuenta.idUsuario,
      idPropietario,
      idPaciente,
      idExpediente,
      contrasenaTemporal: cuenta.contrasenaTemporal
    };
  });
}

module.exports = {
  registrarPropietarioYPaciente
};
