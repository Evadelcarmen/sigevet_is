
'use strict';

const { pool } = require('../conexion');

// Registrar los datos del propietario.
// La cuenta de Usuario se crea previamente mediante credencialesServicio.
async function crearPropietario({ idUsuario, telefono, domicilio }, cx = pool) {
  const [resultado] = await cx.query(
    `INSERT INTO Propietario (idUsuario, telefono, Domicilio)
     VALUES (:idUsuario, :telefono, :domicilio)`,
    { idUsuario, telefono, domicilio }
  );

  return resultado.insertId;
}

// Registrar una mascota asociada a su propietario.
async function crearPaciente({
  idPropietario,
  nombre,
  especie,
  raza = null,
  sexo = null,
  fechaNacimiento = null,
  peso = null
}, cx = pool) {
  const [resultado] = await cx.query(
    `INSERT INTO Paciente
      (idPropietario, Nombre, Especie, Raza, Sexo, FechaNacimiento, Peso)
     VALUES
      (:idPropietario, :nombre, :especie, :raza, :sexo, :fechaNacimiento, :peso)`,
    {
      idPropietario,
      nombre,
      especie,
      raza,
      sexo,
      fechaNacimiento,
      peso
    }
  );

  return resultado.insertId;
}

// Crear el expediente clínico inicial de una mascota.
async function crearExpediente(idPaciente, cx = pool) {
  const [resultado] = await cx.query(
    `INSERT INTO Expediente_Clinico
      (idPaciente, FechaApertura, Alergias, TratamientosVigentes)
     VALUES
      (:idPaciente, NOW(), NULL, NULL)`,
    { idPaciente }
  );

  return resultado.insertId;
}

module.exports = {
  crearPropietario,
  crearPaciente,
  crearExpediente
};
