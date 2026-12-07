'use strict';
// SQL del modulo clinico (UI-17 a UI-22 y UI-25).
// Nunca hay DELETE ni UPDATE sobre Consulta o Cartilla_de_Vacunacion (RNF-12).
const { pool } = require('../conexion');

async function veterinarioPorUsuario(idUsuario, cx = pool) {
  const [f] = await cx.query('SELECT idVeterinario FROM Veterinario WHERE idUsuario = :idUsuario', { idUsuario });
  return f[0] || null;
}

// ---------- Agenda y citas ----------
async function agendaDelDia(idVeterinario, fecha, cx = pool) {
  const [f] = await cx.query(
    `SELECT c.idCita, c.idPaciente, c.Fecha, c.Hora, c.Estado, c.Motivo,
            p.Nombre AS paciente, p.Especie, p.Raza, s.Nombre AS servicio
       FROM Cita c
       INNER JOIN Paciente p ON p.idPaciente = c.idPaciente
       INNER JOIN Servicio s ON s.idServicio = c.idServicio
      WHERE c.idVeterinario = :idVeterinario AND c.Fecha = :fecha
      ORDER BY c.Hora, c.idCita`,
    { idVeterinario, fecha });
  return f;
}

async function citaPorId(idCita, cx = pool) {
  const [f] = await cx.query(
    `SELECT idCita, idPaciente, idPropietario, idVeterinario, idServicio, Fecha, Hora, Motivo, Estado
       FROM Cita WHERE idCita = :idCita`,
    { idCita });
  return f[0] || null;
}

async function citaEnAtencion(idPaciente, idVeterinario, cx = pool) {
  const [f] = await cx.query(
    `SELECT idCita, idServicio FROM Cita
      WHERE idPaciente = :idPaciente AND idVeterinario = :idVeterinario AND Estado = 'En atención'
      ORDER BY Fecha DESC, Hora DESC LIMIT 1`,
    { idPaciente, idVeterinario });
  return f[0] || null;
}

// Cambia el estado solo si la cita sigue en el estado esperado y es del veterinario.
async function cambiarEstadoCita({ idCita, idVeterinario, anterior, nuevo }, cx = pool) {
  const [r] = await cx.query(
    `UPDATE Cita SET Estado = :nuevo
      WHERE idCita = :idCita AND idVeterinario = :idVeterinario AND Estado = :anterior`,
    { idCita, idVeterinario, anterior, nuevo });
  return r.affectedRows === 1;
}

// ---------- Pacientes y expediente ----------
async function buscarPacientes(texto, cx = pool) {
  const [f] = await cx.query(
    `SELECT p.idPaciente, p.Nombre, p.Especie, p.Raza, u.nombrecompleto AS propietario
       FROM Paciente p
       INNER JOIN Propietario pr ON pr.idPropietario = p.idPropietario
       INNER JOIN Usuario u ON u.idUsuario = pr.idUsuario
      WHERE p.Nombre LIKE :patron OR u.nombrecompleto LIKE :patron
      ORDER BY p.Nombre, p.idPaciente LIMIT 50`,
    { patron: `%${String(texto).replace(/[\\%_]/g, '\\$&')}%` });
  return f;
}

async function pacienteConExpediente(idPaciente, cx = pool) {
  const [f] = await cx.query(
    `SELECT p.idPaciente, p.Nombre, p.Especie, p.Raza, p.Sexo, p.FechaNacimiento, p.Peso,
            u.nombrecompleto AS propietario,
            e.idExpediente, e.FechaApertura, e.Alergias, e.TratamientosVigentes
       FROM Paciente p
       INNER JOIN Propietario pr ON pr.idPropietario = p.idPropietario
       INNER JOIN Usuario u ON u.idUsuario = pr.idUsuario
       LEFT JOIN Expediente_Clinico e ON e.idPaciente = p.idPaciente
      WHERE p.idPaciente = :idPaciente`,
    { idPaciente });
  return f[0] || null;
}

async function actualizarExpediente({ idExpediente, alergias, tratamientos }, cx = pool) {
  await cx.query(
    `UPDATE Expediente_Clinico SET Alergias = :alergias, TratamientosVigentes = :tratamientos
      WHERE idExpediente = :idExpediente`,
    { idExpediente, alergias, tratamientos });
}

// ---------- Consultas ----------
const SELECT_CONSULTA = `
  SELECT co.idConsulta, co.idCita, co.idExpediente, co.idVeterinario, co.FechaHora, co.Peso, co.Signos,
         co.Diagnostico, co.Tratamiento, co.Recomendaciones, co.FechaSugeridaRevision,
         ex.idPaciente, u.nombrecompleto AS veterinario
    FROM Consulta co
    INNER JOIN Expediente_Clinico ex ON ex.idExpediente = co.idExpediente
    INNER JOIN Veterinario v ON v.idVeterinario = co.idVeterinario
    INNER JOIN Usuario u ON u.idUsuario = v.idUsuario`;

async function consultasDeExpediente(idExpediente, cx = pool) {
  const [f] = await cx.query(
    `${SELECT_CONSULTA} WHERE co.idExpediente = :idExpediente ORDER BY co.FechaHora DESC, co.idConsulta DESC`,
    { idExpediente });
  return f;
}

async function consultaPorId(idConsulta, bloquear = false, cx = pool) {
  const [f] = await cx.query(
    `${SELECT_CONSULTA} WHERE co.idConsulta = :idConsulta${bloquear ? ' FOR UPDATE' : ''}`,
    { idConsulta });
  return f[0] || null;
}

async function insertarConsulta(d, cx = pool) {
  const [r] = await cx.query(
    `INSERT INTO Consulta (idCita, idExpediente, idVeterinario, FechaHora, Peso, Signos, Diagnostico,
                           Tratamiento, Recomendaciones, FechaSugeridaRevision)
     VALUES (:idCita, :idExpediente, :idVeterinario, :fechaHora, :peso, :signos, :diagnostico,
             :tratamiento, :recomendaciones, :fechaRevision)`,
    d);
  return r.insertId;
}

async function serviciosActivos(cx = pool) {
  const [f] = await cx.query(
    'SELECT idServicio, Nombre, DuracionEstimada FROM Servicio WHERE Activo = 1 ORDER BY Nombre');
  return f;
}

async function insertarServicioRealizado(idConsulta, idServicio, cx = pool) {
  await cx.query('INSERT INTO Servicio_Realizado (idConsulta, idServicio) VALUES (:idConsulta, :idServicio)',
    { idConsulta, idServicio });
}

async function serviciosDeExpediente(idExpediente, cx = pool) {
  const [f] = await cx.query(
    `SELECT sr.idConsulta, s.Nombre
       FROM Servicio_Realizado sr
       INNER JOIN Consulta co ON co.idConsulta = sr.idConsulta
       INNER JOIN Servicio s ON s.idServicio = sr.idServicio
      WHERE co.idExpediente = :idExpediente ORDER BY s.Nombre`,
    { idExpediente });
  return f;
}

// ---------- Enmiendas ----------
async function enmiendasDeExpediente(idExpediente, cx = pool) {
  const [f] = await cx.query(
    `SELECT e.idEnmienda, e.idConsulta, e.FechaHora, e.CampoCorregido, e.DatoOriginal, e.Justificacion,
            e.Estado, u.nombrecompleto AS autor, ud.nombrecompleto AS director
       FROM Enmienda_Clinica e
       INNER JOIN Consulta co ON co.idConsulta = e.idConsulta
       INNER JOIN Veterinario v ON v.idVeterinario = e.idVeterinario
       INNER JOIN Usuario u ON u.idUsuario = v.idUsuario
       LEFT JOIN Usuario ud ON ud.idUsuario = e.idUsuario
      WHERE co.idExpediente = :idExpediente
      ORDER BY e.FechaHora, e.idEnmienda`,
    { idExpediente });
  return f;
}

async function enmiendasDeConsulta(idConsulta, cx = pool) {
  const [f] = await cx.query(
    `SELECT idEnmienda, idConsulta, FechaHora, CampoCorregido, DatoOriginal, Justificacion, Estado
       FROM Enmienda_Clinica WHERE idConsulta = :idConsulta ORDER BY FechaHora, idEnmienda`,
    { idConsulta });
  return f;
}

async function insertarEnmienda(d, cx = pool) {
  const [r] = await cx.query(
    `INSERT INTO Enmienda_Clinica (idConsulta, idVeterinario, FechaHora, CampoCorregido, DatoOriginal,
                                   Justificacion, Estado)
     VALUES (:idConsulta, :idVeterinario, :fechaHora, :campo, :datoOriginal, :justificacion, :estado)`,
    d);
  return r.insertId;
}

const SELECT_SOLICITUD = `
  SELECT e.idEnmienda, e.idConsulta, e.FechaHora, e.CampoCorregido, e.DatoOriginal, e.Justificacion, e.Estado,
         co.FechaHora AS fechaConsulta, p.Nombre AS paciente, u.nombrecompleto AS autor
    FROM Enmienda_Clinica e
    INNER JOIN Consulta co ON co.idConsulta = e.idConsulta
    INNER JOIN Expediente_Clinico ex ON ex.idExpediente = co.idExpediente
    INNER JOIN Paciente p ON p.idPaciente = ex.idPaciente
    INNER JOIN Veterinario v ON v.idVeterinario = e.idVeterinario
    INNER JOIN Usuario u ON u.idUsuario = v.idUsuario`;

async function solicitudesPendientes(cx = pool) {
  const [f] = await cx.query(`${SELECT_SOLICITUD} WHERE e.Estado = 'Pendiente' ORDER BY e.FechaHora, e.idEnmienda`);
  return f;
}

async function enmiendaPorId(idEnmienda, cx = pool) {
  const [f] = await cx.query(`${SELECT_SOLICITUD} WHERE e.idEnmienda = :idEnmienda FOR UPDATE`, { idEnmienda });
  return f[0] || null;
}

// Solo dictamina solicitudes que sigan pendientes. FechaHora pasa a ser la del dictamen.
async function dictaminar({ idEnmienda, estado, idUsuario, fechaHora, justificacion }, cx = pool) {
  const [r] = await cx.query(
    `UPDATE Enmienda_Clinica
        SET Estado = :estado, idUsuario = :idUsuario, FechaHora = :fechaHora, Justificacion = :justificacion
      WHERE idEnmienda = :idEnmienda AND Estado = 'Pendiente'`,
    { idEnmienda, estado, idUsuario, fechaHora, justificacion });
  return r.affectedRows === 1;
}

// ---------- Vacunacion ----------
async function catalogoVacunas(cx = pool) {
  const [f] = await cx.query(
    `SELECT idVacuna, Nombre, EspecieDestinada, PeriodoRefuerzoSugerido, DosisSugerida, ViaAdministracion
       FROM Vacuna ORDER BY Nombre`);
  return f;
}

async function cartilla(idPaciente, cx = pool) {
  const [f] = await cx.query(
    `SELECT cv.idVacuna, cv.FechaAplicacion, cv.DosisAplicada, cv.ProximaAplicacion,
            va.Nombre AS vacuna, u.nombrecompleto AS veterinario
       FROM Cartilla_de_Vacunacion cv
       INNER JOIN Vacuna va ON va.idVacuna = cv.idVacuna
       INNER JOIN Veterinario v ON v.idVeterinario = cv.idVeterinario
       INNER JOIN Usuario u ON u.idUsuario = v.idUsuario
      WHERE cv.idPaciente = :idPaciente
      ORDER BY cv.FechaAplicacion DESC, va.Nombre`,
    { idPaciente });
  return f;
}

async function insertarVacunacion(d, cx = pool) {
  await cx.query(
    `INSERT INTO Cartilla_de_Vacunacion (idPaciente, idVacuna, FechaAplicacion, idVeterinario,
                                         DosisAplicada, ProximaAplicacion)
     VALUES (:idPaciente, :idVacuna, :fechaAplicacion, :idVeterinario, :dosis, :proxima)`,
    d);
}

module.exports = {
  veterinarioPorUsuario, agendaDelDia, citaPorId, citaEnAtencion, cambiarEstadoCita,
  buscarPacientes, pacienteConExpediente, actualizarExpediente,
  consultasDeExpediente, consultaPorId, insertarConsulta,
  serviciosActivos, insertarServicioRealizado, serviciosDeExpediente,
  enmiendasDeExpediente, enmiendasDeConsulta, insertarEnmienda,
  solicitudesPendientes, enmiendaPorId, dictaminar,
  catalogoVacunas, cartilla, insertarVacunacion,
};
