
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

// Detectar posibles propietarios duplicados antes del registro.
async function detectarPropietariosDuplicados(datos, cx = pool) {
  const correo = String(datos.correo || '')
    .trim()
    .toLowerCase();

  const telefono = String(datos.telefono || '')
    .replace(/\D/g, '');

  const nombre = String(datos.nombrecompleto || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

  const condiciones = [];
  const parametros = {};

  if (correo) {
    condiciones.push('LOWER(TRIM(u.correo)) = :correo');
    parametros.correo = correo;
  }

  if (telefono) {
    condiciones.push(`
      REGEXP_REPLACE(pr.telefono, '[^0-9]', '') = :telefono
    `);
    parametros.telefono = telefono;
  }

  if (nombre) {
    condiciones.push(
      'LOWER(TRIM(u.nombrecompleto)) = :nombre'
    );
    parametros.nombre = nombre;
  }

  if (condiciones.length === 0) {
    return [];
  }

  const [filas] = await cx.query(
    `SELECT
       pr.idPropietario,
       u.nombrecompleto AS nombrePropietario,
       u.correo,
       pr.telefono
     FROM Propietario pr
     INNER JOIN Usuario u ON u.idUsuario = pr.idUsuario
     WHERE ${condiciones.join(' OR ')}
     ORDER BY u.nombrecompleto ASC
     LIMIT 50`,
    parametros
  );

  return filas;
}

// Buscar propietarios y pacientes mediante búsqueda general
// y filtros específicos.
async function buscarPropietariosYPacientes(filtros = {}, cx = pool) {
  const {
    busqueda,
    nombrePropietario,
    correo,
    telefono,
    nombrePaciente,
    especie,
    raza
  } = filtros;

  const condiciones = [];
  const parametros = {};

  if (busqueda) {
    condiciones.push(`(
      u.nombrecompleto LIKE :busqueda
      OR u.correo LIKE :busqueda
      OR pr.telefono LIKE :busqueda
      OR p.Nombre LIKE :busqueda
      OR p.Especie LIKE :busqueda
      OR p.Raza LIKE :busqueda
    )`);

    parametros.busqueda = `%${busqueda}%`;
  }

  const filtrosEspecificos = [
    ['nombrePropietario', 'u.nombrecompleto'],
    ['correo', 'u.correo'],
    ['telefono', 'pr.telefono'],
    ['nombrePaciente', 'p.Nombre'],
    ['especie', 'p.Especie'],
    ['raza', 'p.Raza']
  ];

  for (const [campo, columna] of filtrosEspecificos) {
    if (filtros[campo]) {
      condiciones.push(`${columna} LIKE :${campo}`);
      parametros[campo] = `%${filtros[campo]}%`;
    }
  }

  if (condiciones.length === 0) {
    return [];
  }

  const [filas] = await cx.query(
    `SELECT
       u.idUsuario,
       pr.idPropietario,
       u.nombrecompleto AS nombrePropietario,
       u.correo,
       pr.telefono,
       pr.Domicilio AS domicilio,
       u.Estado AS estado,
       p.idPaciente,
       p.Nombre AS nombrePaciente,
       p.Especie AS especie,
       p.Raza AS raza,
       p.Sexo AS sexo,
       p.FechaNacimiento AS fechaNacimiento,
       p.Peso AS peso
     FROM Propietario pr
     INNER JOIN Usuario u ON u.idUsuario = pr.idUsuario
     LEFT JOIN Paciente p ON p.idPropietario = pr.idPropietario
     WHERE ${condiciones.join(' AND ')}
     ORDER BY u.nombrecompleto ASC, p.Nombre ASC
     LIMIT 100`,
    parametros
  );

  return filas;
}

// UI-07: consultar los datos del paciente y su propietario
// y bloquear ambos registros durante la transacción.
async function buscarPacienteParaEdicion(idPaciente, cx = pool) {
  const [filas] = await cx.query(
    `SELECT
       p.idPaciente,
       p.idPropietario,
       p.Nombre AS nombrePaciente,
       p.Especie AS especie,
       p.Raza AS raza,
       p.Sexo AS sexo,
       p.FechaNacimiento AS fechaNacimiento,
       p.Peso AS peso,
       pr.idUsuario,
       pr.telefono,
       pr.Domicilio AS domicilio
     FROM Paciente p
     INNER JOIN Propietario pr
       ON pr.idPropietario = p.idPropietario
     WHERE p.idPaciente = :idPaciente
     LIMIT 1
     FOR UPDATE`,
    { idPaciente }
  );

  return filas[0] || null;
}

// UI-07: actualizar los datos de contacto del propietario.
async function actualizarPropietario({
  idPropietario,
  telefono,
  domicilio
}, cx = pool) {
  const [resultado] = await cx.query(
    `UPDATE Propietario
        SET telefono = :telefono,
            Domicilio = :domicilio
      WHERE idPropietario = :idPropietario`,
    { idPropietario, telefono, domicilio }
  );

  return resultado.affectedRows;
}

// UI-07: actualizar las características del paciente.
// No modifica su expediente clínico ni su historial.
async function actualizarPaciente({
  idPaciente,
  nombre,
  especie,
  raza,
  sexo,
  fechaNacimiento,
  peso
}, cx = pool) {
  const [resultado] = await cx.query(
    `UPDATE Paciente
        SET Nombre = :nombre,
            Especie = :especie,
            Raza = :raza,
            Sexo = :sexo,
            FechaNacimiento = :fechaNacimiento,
            Peso = :peso
      WHERE idPaciente = :idPaciente`,
    {
      idPaciente,
      nombre,
      especie,
      raza,
      sexo,
      fechaNacimiento,
      peso
    }
  );

  return resultado.affectedRows;
}

module.exports = {
  crearPropietario,
  crearPaciente,
  crearExpediente,
  buscarPropietariosYPacientes,
  detectarPropietariosDuplicados,
  buscarPacienteParaEdicion,
  actualizarPropietario,
  actualizarPaciente
};
