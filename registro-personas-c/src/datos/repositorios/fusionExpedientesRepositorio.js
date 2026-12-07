
'use strict';

const { pool } = require('../conexion');

/**
 * Busca el expediente clínico de un paciente,
 * comprobando que pertenezca al propietario indicado.
 *
 * No modifica información.
 * Acepta cx para participar en una transacción.
 */
async function buscarExpedienteDePaciente(
  { idPaciente, idPropietario },
  cx = pool
) {
  const [filas] = await cx.query(
    `SELECT
       p.idPaciente,
       p.Nombre AS nombrePaciente,
       p.Especie AS especie,
       p.idPropietario,
       pr.idUsuario,
       u.nombrecompleto AS nombrePropietario,
       e.idExpediente,
       e.FechaApertura,
       e.Alergias,
       e.TratamientosVigentes
     FROM Paciente p
     INNER JOIN Propietario pr
       ON pr.idPropietario = p.idPropietario
     INNER JOIN Usuario u
       ON u.idUsuario = pr.idUsuario
     LEFT JOIN Expediente_Clinico e
       ON e.idPaciente = p.idPaciente
     WHERE p.idPaciente = :idPaciente
       AND pr.idPropietario = :idPropietario
     LIMIT 1`,
    { idPaciente, idPropietario }
  );

  return filas[0] || null;
}

/**
 * Obtiene todas las consultas asociadas a un expediente.
 *
 * Incluye el nombre del veterinario responsable.
 * Ordena las consultas de la más reciente a la más antigua.
 *
 * No modifica ni elimina registros clínicos.
 */
async function obtenerHistorialDeExpediente(
  { idExpediente },
  cx = pool
) {
  const [filas] = await cx.query(
    `SELECT
       c.idConsulta,
       c.idExpediente,
       c.idVeterinario,
       uv.nombrecompleto AS nombreVeterinario,
       c.FechaHora,
       c.Peso,
       c.Signos,
       c.Diagnostico,
       c.Tratamiento,
       c.Recomendaciones,
       c.FechaSugeridaRevision
     FROM Consulta c
     INNER JOIN Veterinario v
       ON v.idVeterinario = c.idVeterinario
     INNER JOIN Usuario uv
       ON uv.idUsuario = v.idUsuario
     WHERE c.idExpediente = :idExpediente
     ORDER BY c.FechaHora DESC, c.idConsulta DESC`,
    { idExpediente }
  );

  return filas;
}

module.exports = {
  buscarExpedienteDePaciente,
  obtenerHistorialDeExpediente
};
