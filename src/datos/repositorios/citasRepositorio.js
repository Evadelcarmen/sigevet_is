'use strict';
// Unico lugar donde se escribe SQL sobre Cita (modulo citas/ y estados/).
// Cada funcion acepta `cx` (conexion de una unidad de trabajo) para participar en una transaccion.
const { pool } = require('../conexion');

// Los 7 estados exactos de la BD (no escribirlos a mano en otros archivos).
const ESTADO = Object.freeze({
  SOLICITADA: 'Solicitada',
  CONFIRMADA: 'Confirmada',
  EN_ESPERA: 'En espera',
  EN_ATENCION: 'En atención',
  FINALIZADA: 'Finalizada',
  CANCELADA: 'Cancelada',
  NO_PRESENTADA: 'No presentada',
});

// Estados que ocupan el horario del veterinario (una cancelada o no presentada lo libera).
const ESTADOS_QUE_OCUPAN = Object.freeze([
  ESTADO.SOLICITADA, ESTADO.CONFIRMADA, ESTADO.EN_ESPERA, ESTADO.EN_ATENCION, ESTADO.FINALIZADA,
]);
// Constantes fijas (nunca datos del usuario), por eso se pueden armar como texto.
const OCUPAN_SQL = ESTADOS_QUE_OCUPAN.map((e) => `'${e}'`).join(', ');

// Fecha y hora salen como texto (AAAA-MM-DD y HH:MM) para evitar problemas de zona horaria.
const SELECT_CITA = `
  SELECT c.idCita, c.idPaciente, c.idPropietario, c.idVeterinario, c.idServicio,
         DATE_FORMAT(c.Fecha, '%Y-%m-%d') AS Fecha,
         LEFT(CAST(c.Hora AS CHAR), 5)    AS Hora,
         c.Motivo, c.Estado,
         p.Nombre AS paciente,
         s.Nombre AS servicio, s.DuracionEstimada AS duracion,
         uv.nombrecompleto AS medico,
         up.nombrecompleto AS propietario
    FROM Cita c
    INNER JOIN Paciente    p  ON p.idPaciente    = c.idPaciente
    INNER JOIN Servicio    s  ON s.idServicio    = c.idServicio
    INNER JOIN Veterinario v  ON v.idVeterinario = c.idVeterinario
    INNER JOIN Usuario     uv ON uv.idUsuario    = v.idUsuario
    INNER JOIN Propietario pr ON pr.idPropietario = c.idPropietario
    INNER JOIN Usuario     up ON up.idUsuario    = pr.idUsuario`;

async function buscarPorId(idCita, cx = pool) {
  const [filas] = await cx.query(`${SELECT_CITA} WHERE c.idCita = :idCita LIMIT 1`, { idCita });
  return filas[0] || null;
}

// Filtros opcionales: estado, fecha, desde, hasta, idVeterinario, idPropietario, idPaciente.
async function listar(filtros = {}, cx = pool) {
  const condiciones = [];
  const parametros = {};
  if (filtros.estado)        { condiciones.push('c.Estado = :estado');                 parametros.estado = filtros.estado; }
  if (filtros.fecha)         { condiciones.push('c.Fecha = :fecha');                   parametros.fecha = filtros.fecha; }
  if (filtros.desde)         { condiciones.push('c.Fecha >= :desde');                  parametros.desde = filtros.desde; }
  if (filtros.hasta)         { condiciones.push('c.Fecha <= :hasta');                  parametros.hasta = filtros.hasta; }
  if (filtros.idVeterinario) { condiciones.push('c.idVeterinario = :idVeterinario');   parametros.idVeterinario = filtros.idVeterinario; }
  if (filtros.idPropietario) { condiciones.push('c.idPropietario = :idPropietario');   parametros.idPropietario = filtros.idPropietario; }
  if (filtros.idPaciente)    { condiciones.push('c.idPaciente = :idPaciente');         parametros.idPaciente = filtros.idPaciente; }
  const donde = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  const [filas] = await cx.query(`${SELECT_CITA} ${donde} ORDER BY c.Fecha, c.Hora`, parametros);
  return filas;
}

async function crear({ idPaciente, idPropietario, idVeterinario, idServicio, fecha, hora, motivo, estado = ESTADO.SOLICITADA }, cx = pool) {
  const [r] = await cx.query(
    `INSERT INTO Cita (idPaciente, idPropietario, idVeterinario, idServicio, Fecha, Hora, Motivo, Estado)
     VALUES (:idPaciente, :idPropietario, :idVeterinario, :idServicio, :fecha, :hora, :motivo, :estado)`,
    { idPaciente, idPropietario, idVeterinario, idServicio, fecha, hora, motivo, estado });
  return r.insertId;
}

// Modificar fecha, hora, servicio o motivo (el veterinario no cambia aqui: eso es reasignar).
async function modificar(idCita, { fecha, hora, idServicio, motivo }, cx = pool) {
  const [r] = await cx.query(
    `UPDATE Cita
        SET Fecha = :fecha, Hora = :hora, idServicio = :idServicio, Motivo = :motivo
      WHERE idCita = :idCita`,
    { idCita, fecha, hora, idServicio, motivo });
  return r.affectedRows;
}

async function reasignar(idCita, idVeterinario, cx = pool) {
  const [r] = await cx.query(
    'UPDATE Cita SET idVeterinario = :idVeterinario WHERE idCita = :idCita',
    { idCita, idVeterinario });
  return r.affectedRows;
}

async function cambiarEstado(idCita, estado, cx = pool) {
  const [r] = await cx.query(
    'UPDATE Cita SET Estado = :estado WHERE idCita = :idCita',
    { idCita, estado });
  return r.affectedRows;
}

// Citas del veterinario ese dia que ocupan horario (para calcular huecos libres).
async function listarOcupadasDelDia(idVeterinario, fecha, cx = pool) {
  const [filas] = await cx.query(
    `SELECT c.idCita,
            LEFT(CAST(c.Hora AS CHAR), 5) AS Hora,
            s.DuracionEstimada AS duracion
       FROM Cita c
       INNER JOIN Servicio s ON s.idServicio = c.idServicio
      WHERE c.idVeterinario = :idVeterinario
        AND c.Fecha = :fecha
        AND c.Estado IN (${OCUPAN_SQL})
      ORDER BY c.Hora`,
    { idVeterinario, fecha });
  return filas;
}

// Devuelve las citas que se traslapan con [hora, hora + duracion) del veterinario.
// Dos intervalos se traslapan si inicio_existente < fin_nuevo Y fin_existente > inicio_nuevo
// (una cita que termina a las 9:30 no choca con otra que empieza a las 9:30).
// idCitaExcluir: al modificar o reasignar, para que la cita no choque consigo misma.
// bloquear: dentro de una transaccion, bloquea las filas para evitar dobles reservas simultaneas.
async function buscarTraslape({ idVeterinario, fecha, hora, duracion, idCitaExcluir = 0, bloquear = false }, cx = pool) {
  const [filas] = await cx.query(
    `SELECT c.idCita, LEFT(CAST(c.Hora AS CHAR), 5) AS Hora, s.DuracionEstimada AS duracion, c.Estado
       FROM Cita c
       INNER JOIN Servicio s ON s.idServicio = c.idServicio
      WHERE c.idVeterinario = :idVeterinario
        AND c.Fecha = :fecha
        AND c.idCita <> :idCitaExcluir
        AND c.Estado IN (${OCUPAN_SQL})
        AND c.Hora < ADDTIME(CAST(:hora AS TIME), SEC_TO_TIME(:duracion * 60))
        AND ADDTIME(c.Hora, SEC_TO_TIME(s.DuracionEstimada * 60)) > CAST(:hora AS TIME)
      ${bloquear ? 'FOR UPDATE' : ''}`,
    { idVeterinario, fecha, hora, duracion, idCitaExcluir });
  return filas;
}

// Seguimiento de revisiones (UI-14): consultas con revision sugerida en o antes de `hasta`
// que aun no tienen cita activa agendada. Incluye proximas y vencidas: el servicio decide
// cual es cual comparando FechaSugeridaRevision con la fecha de hoy del servidor.
// No devuelve signos, diagnosticos ni tratamientos (solo paciente, propietario y fecha).
async function listarRevisionesPendientes({ hasta }, cx = pool) {
  const [filas] = await cx.query(
    `SELECT co.idConsulta, co.idVeterinario,
            DATE_FORMAT(co.FechaSugeridaRevision, '%Y-%m-%d') AS FechaSugeridaRevision,
            p.idPaciente, p.Nombre AS paciente, p.idPropietario,
            up.nombrecompleto AS propietario
       FROM Consulta co
       INNER JOIN Expediente_Clinico e ON e.idExpediente = co.idExpediente
       INNER JOIN Paciente p ON p.idPaciente = e.idPaciente
       INNER JOIN Propietario pr ON pr.idPropietario = p.idPropietario
       INNER JOIN Usuario up ON up.idUsuario = pr.idUsuario
      WHERE co.FechaSugeridaRevision IS NOT NULL
        AND co.FechaSugeridaRevision <= :hasta
        AND NOT EXISTS (
              SELECT 1 FROM Cita ci
               WHERE ci.idPaciente = p.idPaciente
                 AND ci.Fecha >= DATE(co.FechaHora)
                 AND ci.Estado IN (${OCUPAN_SQL}))
      ORDER BY co.FechaSugeridaRevision`,
    { hasta });
  return filas;
}

// Lecturas auxiliares que el servicio de citas necesita mientras B y C publican sus repositorios
// (servicios y personas). Cuando existan, se pueden mover alla.

// Que propietario y/o veterinario es el usuario de la sesion (null si no lo es).
async function identidadDeUsuario(idUsuario, cx = pool) {
  const [filas] = await cx.query(
    `SELECT p.idPropietario, v.idVeterinario
       FROM Usuario u
       LEFT JOIN Propietario p ON p.idUsuario = u.idUsuario
       LEFT JOIN Veterinario v ON v.idUsuario = u.idUsuario
      WHERE u.idUsuario = :idUsuario
      LIMIT 1`,
    { idUsuario });
  return filas[0] || { idPropietario: null, idVeterinario: null };
}

// Duracion (minutos) y si el servicio esta activo.
async function buscarServicio(idServicio, cx = pool) {
  const [filas] = await cx.query(
    `SELECT idServicio, Nombre AS nombre, DuracionEstimada AS duracion, Activo AS activo
       FROM Servicio
      WHERE idServicio = :idServicio
      LIMIT 1`,
    { idServicio });
  return filas[0] ? { ...filas[0], activo: Boolean(filas[0].activo) } : null;
}

// Mascota y su propietario (para crear la cita y comprobar la titularidad).
async function buscarPacienteBasico(idPaciente, cx = pool) {
  const [filas] = await cx.query(
    `SELECT idPaciente, idPropietario, Nombre AS nombre
       FROM Paciente
      WHERE idPaciente = :idPaciente
      LIMIT 1`,
    { idPaciente });
  return filas[0] || null;
}
// Mascotas de un propietario, para el selector del formulario de cita.
async function listarPacientesDePropietario(idPropietario, cx = pool) {
  const [filas] = await cx.query(
    `SELECT idPaciente, idPropietario, Nombre AS nombre, Especie AS especie, Raza AS raza
       FROM Paciente
      WHERE idPropietario = :idPropietario
      ORDER BY Nombre`,
    { idPropietario });
  return filas;
}
// Busqueda de mascotas para recepcion: por nombre de mascota, de propietario, correo o telefono.
async function buscarPacientesParaCita(texto, cx = pool) {
  const q = String(texto || '').trim();
  if (q.length < 2) return [];
  // Cada palabra escrita debe aparecer en mascota, propietario, correo o telefono (tolera orden y nombres incompletos).
  const palabras = q.split(/\s+/).slice(0, 6);
  const params = {};
  const condiciones = palabras.map((w, i) => {
    params[`w${i}`] = `%${w}%`;
    return `(p.Nombre LIKE :w${i} OR u.nombrecompleto LIKE :w${i} OR u.correo LIKE :w${i} OR pr.telefono LIKE :w${i})`;
  });
  const [filas] = await cx.query(
    `SELECT p.idPaciente, p.Nombre AS nombre, p.Especie AS especie, p.Raza AS raza,
            pr.idPropietario, u.nombrecompleto AS propietario
       FROM Paciente p
       INNER JOIN Propietario pr ON pr.idPropietario = p.idPropietario
       INNER JOIN Usuario u ON u.idUsuario = pr.idUsuario
      WHERE ${condiciones.join(' AND ')}
      ORDER BY u.nombrecompleto, p.Nombre
      LIMIT 20`,
    params);
  return filas;
}
module.exports = {
  ESTADO,
  ESTADOS_QUE_OCUPAN,
  buscarPorId,
  listar,
  crear,
  modificar,
  reasignar,
  cambiarEstado,
  listarOcupadasDelDia,
  buscarTraslape,
  listarRevisionesPendientes,
  identidadDeUsuario,
  buscarServicio,
  buscarPacienteBasico,
  listarPacientesDePropietario,
  buscarPacientesParaCita,
};