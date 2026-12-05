'use strict';

const { pool } = require('../conexion');

/**
 * Obtiene el idVeterinario asociado a un idUsuario.
 */
async function obtenerIdVeterinarioPorUsuario(idUsuario) {
  const [filas] = await pool.query(
    'SELECT idVeterinario FROM Veterinario WHERE idUsuario = :idUsuario LIMIT 1',
    { idUsuario }
  );
  return filas.length > 0 ? filas[0].idVeterinario : null;
}

/**
 * Solicitudes de cita pendientes enviadas por propietarios (CU-11 / UI-12).
 */
async function listarSolicitudesCitaPendientes() {
  const [filas] = await pool.query(`
    SELECT
      c.idCita,
      c.Fecha,
      c.Hora,
      c.Motivo,
      p.Nombre AS mascota,
      uProp.nombrecompleto AS propietario
    FROM Cita c
    INNER JOIN Paciente p ON c.idPaciente = p.idPaciente
    INNER JOIN Propietario pr ON c.idPropietario = pr.idPropietario
    INNER JOIN Usuario uProp ON pr.idUsuario = uProp.idUsuario
    WHERE c.Estado = 'Solicitada'
    ORDER BY c.Fecha ASC, c.Hora ASC
  `);
  return filas;
}

/**
 * Movimientos de agenda registrados en Bitacora_de_Auditoria para Recepción (CU-12, CU-13, CU-15).
 */
async function listarEventosCitaRecepcion(limite = 30) {
  const [filas] = await pool.query(`
    SELECT
      b.idEvento,
      b.TipoEvento,
      b.FechaHora,
      b.Descripcion,
      u.nombrecompleto AS usuarioRealizo
    FROM Bitacora_de_Auditoria b
    INNER JOIN Usuario u ON b.idUsuario = u.idUsuario
    WHERE b.EntidadAfectada = 'Cita'
      AND b.TipoEvento IN ('Cancelación de Cita', 'Modificación de Cita', 'Reasignación de Cita', 'Solicitud de Cita')
    ORDER BY b.FechaHora DESC
    LIMIT :limite
  `, { limite });
  return filas;
}

/**
 * Cambios, cancelaciones o reasignaciones que afectan las citas de un Médico Veterinario (RF-46).
 */
async function listarEventosCitaVeterinario(idVeterinario, limite = 30) {
  const [filas] = await pool.query(`
    SELECT
      b.idEvento,
      b.TipoEvento,
      b.FechaHora,
      b.Descripcion,
      u.nombrecompleto AS usuarioRealizo
    FROM Bitacora_de_Auditoria b
    INNER JOIN Usuario u ON b.idUsuario = u.idUsuario
    WHERE b.EntidadAfectada = 'Cita'
      AND b.TipoEvento IN ('Cancelación de Cita', 'Modificación de Cita', 'Reasignación de Cita')
      AND (
        b.Descripcion LIKE CONCAT('%idVeterinario=', :idVeterinario, '%')
        OR EXISTS (
          SELECT 1 FROM Cita c
          WHERE c.idVeterinario = :idVeterinario
            AND b.Descripcion LIKE CONCAT('%idCita=', c.idCita, '%')
        )
      )
    ORDER BY b.FechaHora DESC
    LIMIT :limite
  `, { idVeterinario, limite });
  return filas;
}

/**
 * Correcciones clínicas tardías aprobadas o rechazadas por Dirección (CU-24).
 */
async function listarEnmiendasResueltasVeterinario(idVeterinario, limite = 20) {
  const [filas] = await pool.query(`
    SELECT
      e.idEnmienda,
      e.FechaHora,
      e.CampoCorregido,
      e.Justificacion,
      e.Estado,
      p.idPaciente,
      p.Nombre AS mascota,
      COALESCE(uDir.nombrecompleto, 'Dirección de la clínica') AS usuarioRealizo
    FROM Enmienda_Clinica e
    INNER JOIN Consulta con ON e.idConsulta = con.idConsulta
    INNER JOIN Expediente_Clinico exp ON con.idExpediente = exp.idExpediente
    INNER JOIN Paciente p ON exp.idPaciente = p.idPaciente
    LEFT JOIN Usuario uDir ON e.idUsuario = uDir.idUsuario
    WHERE e.idVeterinario = :idVeterinario
      AND e.Estado IN ('Aprobada', 'Rechazada')
    ORDER BY e.FechaHora DESC
    LIMIT :limite
  `, { idVeterinario, limite });
  return filas;
}

/**
 * Operaciones sobre la tabla Notificacion para correos al Propietario (RF-44, RF-45).
 */
async function obtenerDatosCorreoPropietario(idPropietario) {
  const [filas] = await pool.query(`
    SELECT pr.idPropietario, u.correo, u.nombrecompleto
    FROM Propietario pr
    INNER JOIN Usuario u ON pr.idUsuario = u.idUsuario
    WHERE pr.idPropietario = :idPropietario
    LIMIT 1
  `, { idPropietario });
  return filas.length > 0 ? filas[0] : null;
}

async function crearNotificacionCorreo({ idPropietario, idCita = null, tipo, mensaje }) {
  const [resultado] = await pool.query(`
    INSERT INTO Notificacion (idPropietario, idCita, Tipo, Mensaje, FechaHoraEnvio, EstadoEnvio)
    VALUES (:idPropietario, :idCita, :tipo, :mensaje, NOW(), 'Pendiente')
  `, { idPropietario, idCita, tipo, mensaje });
  return resultado.insertId;
}

async function actualizarEstadoNotificacionCorreo(idNotificacion, estadoEnvio) {
  await pool.query(`
    UPDATE Notificacion
    SET EstadoEnvio = :estadoEnvio, FechaHoraEnvio = NOW()
    WHERE idNotificacion = :idNotificacion
  `, { idNotificacion, estadoEnvio });
}

module.exports = {
  obtenerIdVeterinarioPorUsuario,
  listarSolicitudesCitaPendientes,
  listarEventosCitaRecepcion,
  listarEventosCitaVeterinario,
  listarEnmiendasResueltasVeterinario,
  obtenerDatosCorreoPropietario,
  crearNotificacionCorreo,
  actualizarEstadoNotificacionCorreo,
};