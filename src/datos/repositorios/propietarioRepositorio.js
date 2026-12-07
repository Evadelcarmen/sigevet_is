
'use strict';

const { pool } = require('../conexion');

// Obtener los datos del propietario asociado a la cuenta.
async function obtenerDatosPropietario(idUsuario, cx = pool) {
  const [filas] = await cx.query(
    `SELECT
       u.idUsuario,
       pr.idPropietario,
       u.nombrecompleto,
       u.correo,
       pr.telefono,
       pr.Domicilio AS domicilio
     FROM Usuario u
     INNER JOIN Propietario pr
       ON pr.idUsuario = u.idUsuario
     WHERE u.idUsuario = :idUsuario
     LIMIT 1`,
    { idUsuario }
  );

  return filas[0] || null;
}

// Listar exclusivamente las mascotas del propietario.
async function listarMascotas(idUsuario, cx = pool) {
  const [filas] = await cx.query(
    `SELECT
       p.idPaciente,
       p.Nombre AS nombre,
       p.Especie AS especie,
       p.Raza AS raza,
       p.Sexo AS sexo,
       p.FechaNacimiento AS fechaNacimiento,
       p.Peso AS peso
     FROM Paciente p
     INNER JOIN Propietario pr
       ON pr.idPropietario = p.idPropietario
     WHERE pr.idUsuario = :idUsuario
     ORDER BY p.Nombre ASC`,
    { idUsuario }
  );

  return filas;
}

// Consultar exclusivamente las citas del propietario.
async function listarCitas(idUsuario, cx = pool) {
  const [filas] = await cx.query(
    `SELECT
       c.idCita,
       c.idPaciente,
       c.Fecha AS fecha,
       c.Hora AS hora,
       c.Motivo AS motivo,
       c.Estado AS estado,
       p.Nombre AS nombrePaciente,
       s.Nombre AS nombreServicio,
       u.nombrecompleto AS nombreVeterinario
     FROM Cita c
     INNER JOIN Propietario pr
       ON pr.idPropietario = c.idPropietario
     INNER JOIN Paciente p
       ON p.idPaciente = c.idPaciente
      AND p.idPropietario = pr.idPropietario
     INNER JOIN Servicio s
       ON s.idServicio = c.idServicio
     INNER JOIN Veterinario v
       ON v.idVeterinario = c.idVeterinario
     INNER JOIN Usuario u
       ON u.idUsuario = v.idUsuario
     WHERE pr.idUsuario = :idUsuario
     ORDER BY c.Fecha DESC, c.Hora DESC`,
    { idUsuario }
  );

  return filas;
}

// Actualizar los datos personales y de contacto del propietario.
// La transacción debe ser proporcionada por el servicio.
async function actualizarDatosPropietario(
  idUsuario,
  datos,
  cx = pool
) {
  await cx.query(
    `UPDATE Usuario
        SET nombrecompleto = :nombrecompleto,
            correo = :correo
      WHERE idUsuario = :idUsuario`,
    {
      idUsuario,
      nombrecompleto: datos.nombrecompleto,
      correo: datos.correo
    }
  );

  const [resultado] = await cx.query(
    `UPDATE Propietario
        SET telefono = :telefono,
            Domicilio = :domicilio
      WHERE idUsuario = :idUsuario`,
    {
      idUsuario,
      telefono: datos.telefono,
      domicilio: datos.domicilio
    }
  );

  return resultado.affectedRows;
}

// Listar servicios disponibles para solicitar una cita.
async function listarServiciosActivos(cx = pool) {
  const [filas] = await cx.query(
    `SELECT
       idServicio,
       Nombre AS nombre,
       Descripcion AS descripcion,
       DuracionEstimada AS duracion
     FROM Servicio
     WHERE Activo = 1
     ORDER BY Nombre ASC`
  );

  return filas;
}

module.exports = {
  obtenerDatosPropietario,
  listarMascotas,
  listarCitas,
  actualizarDatosPropietario,
  listarServiciosActivos
};
