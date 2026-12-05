'use strict';
// Buzon de notificaciones del personal (UI-04). Usa la tabla Notificacion SIN cambiarla:
//  - Avisos para propietarios (correo): EstadoEnvio = Pendiente / Enviado / Error  (los maneja el cron)
//  - Avisos para el personal (buzon):   EstadoEnvio = 'Por atender' / 'Atendida'
// Como el buzon nunca usa el valor 'Pendiente', el cron jamas puede enviar por correo un aviso interno.
// "Quien lo realizo" y "que cambio" salen de la bitacora (citas) o de la enmienda (correcciones clinicas).
const { pool } = require('../conexion');

const ESTADO = Object.freeze({ POR_ATENDER: 'Por atender', ATENDIDA: 'Atendida' });

// Tipos que el propio buzon detecta solo (ver sincronizar). Deben coincidir con buzonServicio.TIPO.
const TIPO_SINCRONIZADO = Object.freeze({
  SOLICITUD: 'Solicitud de cita',
  CORRECCION_APROBADA: 'Corrección aprobada',
  CORRECCION_RECHAZADA: 'Corrección rechazada',
});

async function insertar({ idPropietario, idCita = null, idConsulta = null, tipo }, cx = pool) {
  const [r] = await cx.query(
    `INSERT INTO Notificacion (idPropietario, idCita, idConsulta, Tipo, FechaHoraEmision, EstadoEnvio)
     VALUES (:idPropietario, :idCita, :idConsulta, :tipo, NOW(), :estado)`,
    { idPropietario, idCita, idConsulta, tipo, estado: ESTADO.POR_ATENDER });
  return r.insertId;
}

/**
 * Mantiene el buzon al dia SIN depender de que otros modulos avisen (idempotente, se puede repetir):
 *  1. Cada cita 'Solicitada' que aun no tiene aviso de solicitud genera uno para Recepcion.
 *  2. Un aviso de solicitud pasa solo a 'Atendida' cuando la cita ya dejo de estar 'Solicitada'.
 *  3. Cada correccion clinica aprobada o rechazada (ultimos 30 dias) sin aviso genera uno para su medico.
 * Un candado de la base evita que dos personas abriendo el buzon a la vez dupliquen avisos.
 * Devuelve false si otra peticion ya estaba sincronizando.
 */
async function sincronizar() {
  const cx = await pool.getConnection();
  try {
    const [filas] = await cx.query("SELECT GET_LOCK('sigevet_buzon_sync', 0) AS obtenido");
    if (!filas || !filas[0] || Number(filas[0].obtenido) !== 1) return false;
    try {
      const T = TIPO_SINCRONIZADO;
      const p = { solicitud: T.SOLICITUD, aprobada: T.CORRECCION_APROBADA, rechazada: T.CORRECCION_RECHAZADA,
        porAtender: ESTADO.POR_ATENDER, atendida: ESTADO.ATENDIDA };
      await cx.query(
        `INSERT INTO Notificacion (idPropietario, idCita, Tipo, FechaHoraEmision, EstadoEnvio)
         SELECT c.idPropietario, c.idCita, :solicitud, NOW(), :porAtender
           FROM Cita c
          WHERE c.Estado = 'Solicitada'
            AND NOT EXISTS (SELECT 1 FROM Notificacion n WHERE n.idCita = c.idCita AND n.Tipo = :solicitud)`, p);
      await cx.query(
        `UPDATE Notificacion n INNER JOIN Cita c ON c.idCita = n.idCita
            SET n.EstadoEnvio = :atendida
          WHERE n.Tipo = :solicitud AND n.EstadoEnvio = :porAtender AND c.Estado <> 'Solicitada'`, p);
      await cx.query(
        `INSERT INTO Notificacion (idPropietario, idConsulta, Tipo, FechaHoraEmision, EstadoEnvio)
         SELECT pa.idPropietario, e.idConsulta,
                CASE e.Estado WHEN 'Aprobada' THEN :aprobada ELSE :rechazada END, e.FechaHora, :porAtender
           FROM Enmienda_Clinica e
           INNER JOIN Consulta co ON co.idConsulta = e.idConsulta
           INNER JOIN Expediente_Clinico ex ON ex.idExpediente = co.idExpediente
           INNER JOIN Paciente pa ON pa.idPaciente = ex.idPaciente
          WHERE e.Estado IN ('Aprobada', 'Rechazada')
            AND e.FechaHora >= NOW() - INTERVAL 30 DAY
            AND NOT EXISTS (SELECT 1 FROM Notificacion n WHERE n.idConsulta = e.idConsulta
                             AND n.Tipo = CASE e.Estado WHEN 'Aprobada' THEN :aprobada ELSE :rechazada END)`, p);
      return true;
    } finally {
      await cx.query("DO RELEASE_LOCK('sigevet_buzon_sync')").catch(() => {});
    }
  } finally {
    cx.release();
  }
}

const VETERINARIO_DEL_USUARIO = '(SELECT v0.idVeterinario FROM Veterinario v0 WHERE v0.idUsuario = :idUsuario)';

// Quien ve que: Recepcion, los avisos de citas; el medico, los de sus citas y las respuestas a sus correcciones.
const FILTRO_POR_PERFIL = Object.freeze({
  recepcion: 'n.idCita IS NOT NULL',
  medico: `(c.idVeterinario = ${VETERINARIO_DEL_USUARIO}
            OR EXISTS (SELECT 1 FROM Enmienda_Clinica e0
                        WHERE e0.idConsulta = n.idConsulta AND e0.idVeterinario = ${VETERINARIO_DEL_USUARIO}))`,
});

/**
 * Lista los avisos visibles para el perfil. `estado`: 'Por atender' | 'Atendida' | undefined (ambos).
 * `idNotificacion` sirve para comprobar que un aviso concreto es visible para esa persona.
 */
async function listar({ perfil, idUsuario, estado, idNotificacion, limite = 100 }) {
  const filtroPerfil = FILTRO_POR_PERFIL[perfil];
  if (!filtroPerfil) throw new Error(`Perfil de buzon desconocido: ${perfil}`);
  const where = ['n.EstadoEnvio IN (:estados)', filtroPerfil];
  const params = { idUsuario, tipoSolicitud: TIPO_SINCRONIZADO.SOLICITUD,
    estados: estado ? [estado] : [ESTADO.POR_ATENDER, ESTADO.ATENDIDA] };
  if (idNotificacion) { where.push('n.idNotificacion = :idNotificacion'); params.idNotificacion = idNotificacion; }
  const n = Math.min(Math.max(parseInt(limite, 10) || 100, 1), 300);

  const [filas] = await pool.query(
    `SELECT n.idNotificacion, n.Tipo, n.FechaHoraEmision, n.EstadoEnvio AS estadoInterno,
            n.idCita, n.idConsulta, up.nombrecompleto AS propietario,
            COALESCE(pc.Nombre, pk.Nombre) AS mascota, COALESCE(c.idPaciente, ex.idPaciente) AS idPaciente,
            c.Fecha, c.Hora, c.Motivo,
            COALESCE(
              (SELECT ub.nombrecompleto FROM Bitacora_de_Auditoria b
                 INNER JOIN Usuario ub ON ub.idUsuario = b.idUsuario
                WHERE b.EntidadAfectada = 'Cita'
                  AND b.Descripcion LIKE CONCAT('%[idCita=', n.idCita, ']%')
                  AND b.FechaHora <= n.FechaHoraEmision
                ORDER BY b.FechaHora DESC, b.idEvento DESC LIMIT 1),
              (SELECT ua.nombrecompleto FROM Enmienda_Clinica e
                 INNER JOIN Usuario ua ON ua.idUsuario = e.idUsuario
                WHERE e.idConsulta = n.idConsulta
                ORDER BY e.FechaHora DESC, e.idEnmienda DESC LIMIT 1),
              CASE WHEN n.Tipo = :tipoSolicitud THEN up.nombrecompleto END
            ) AS realizadoPor,
            COALESCE(
              (SELECT b.Descripcion FROM Bitacora_de_Auditoria b
                WHERE b.EntidadAfectada = 'Cita'
                  AND b.Descripcion LIKE CONCAT('%[idCita=', n.idCita, ']%')
                  AND b.FechaHora <= n.FechaHoraEmision
                ORDER BY b.FechaHora DESC, b.idEvento DESC LIMIT 1),
              (SELECT CONCAT('Campo: ', e.CampoCorregido, ' · Justificación: ', e.Justificacion) FROM Enmienda_Clinica e
                WHERE e.idConsulta = n.idConsulta
                ORDER BY e.FechaHora DESC, e.idEnmienda DESC LIMIT 1),
              CASE WHEN n.Tipo = :tipoSolicitud THEN CONCAT('Motivo: ', c.Motivo) END
            ) AS detalle
       FROM Notificacion n
       INNER JOIN Propietario pr ON pr.idPropietario = n.idPropietario
       INNER JOIN Usuario up ON up.idUsuario = pr.idUsuario
       LEFT JOIN Cita c ON c.idCita = n.idCita
       LEFT JOIN Paciente pc ON pc.idPaciente = c.idPaciente
       LEFT JOIN Consulta co ON co.idConsulta = n.idConsulta
       LEFT JOIN Expediente_Clinico ex ON ex.idExpediente = co.idExpediente
       LEFT JOIN Paciente pk ON pk.idPaciente = ex.idPaciente
      WHERE ${where.join(' AND ')}
      ORDER BY n.FechaHoraEmision DESC, n.idNotificacion DESC
      LIMIT ${n}`,
    params);
  return filas;
}

/** Pasa un aviso de 'Por atender' a 'Atendida'. Devuelve true si cambio. */
async function marcarAtendida(idNotificacion, cx = pool) {
  const [r] = await cx.query(
    `UPDATE Notificacion SET EstadoEnvio = :atendida
      WHERE idNotificacion = :idNotificacion AND EstadoEnvio = :porAtender`,
    { atendida: ESTADO.ATENDIDA, porAtender: ESTADO.POR_ATENDER, idNotificacion });
  return r.affectedRows > 0;
}

module.exports = { ESTADO, TIPO_SINCRONIZADO, insertar, sincronizar, listar, marcarAtendida };
