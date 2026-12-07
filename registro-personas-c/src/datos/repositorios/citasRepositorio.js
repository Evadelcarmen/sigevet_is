
'use strict';

const { pool } = require('../conexion');

// Obtener el identificador del propietario a partir de la sesión.
async function obtenerIdPropietario(idUsuario, cx = pool) {
  const [filas] = await cx.query(
    `SELECT idPropietario
       FROM Propietario
      WHERE idUsuario = :idUsuario
      LIMIT 1`,
    { idUsuario }
  );

  return filas[0]?.idPropietario || null;
}

// Listar las citas de un propietario.
async function listarMisCitas(idPropietario, cx = pool) {
  const [filas] = await cx.query(
    `SELECT
       c.idCita,
       c.Fecha AS fecha,
       c.Hora AS hora,
       c.Motivo AS motivo,
       c.Estado AS estado,
       p.idPaciente,
       p.Nombre AS nombrePaciente,
       s.Nombre AS nombreServicio,
       u.nombrecompleto AS nombreVeterinario
     FROM Cita c
     INNER JOIN Paciente p ON p.idPaciente = c.idPaciente
     INNER JOIN Servicio s ON s.idServicio = c.idServicio
     INNER JOIN Veterinario v ON v.idVeterinario = c.idVeterinario
     INNER JOIN Usuario u ON u.idUsuario = v.idUsuario
     WHERE c.idPropietario = :idPropietario
     ORDER BY c.Fecha DESC, c.Hora DESC`,
    { idPropietario }
  );

  return filas;
}

// Obtener mascotas pertenecientes al propietario.
async function listarMascotas(idPropietario, cx = pool) {
  const [filas] = await cx.query(
    `SELECT
       idPaciente,
       Nombre AS nombre,
       Especie AS especie,
       Raza AS raza,
       Sexo AS sexo,
       FechaNacimiento AS fechaNacimiento,
       Peso AS peso
     FROM Paciente
     WHERE idPropietario = :idPropietario
     ORDER BY Nombre ASC`,
    { idPropietario }
  );

  return filas;
}

// Obtener servicios disponibles.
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

// Obtener veterinarios con turnos disponibles.
async function listarTurnosDisponibles(cx = pool) {
  const [filas] = await cx.query(
    `SELECT
       v.idVeterinario,
       u.nombrecompleto AS nombreVeterinario,
       t.idTurno,
       t.DiaSemana AS diaSemana,
       t.HoraInicio AS horaInicio,
       t.HoraFin AS horaFin
     FROM Turno_del_Veterinario t
     INNER JOIN Veterinario v ON v.idVeterinario = t.idVeterinario
     INNER JOIN Usuario u ON u.idUsuario = v.idUsuario
     WHERE t.EstadoAusencia = 0
       AND u.Estado = 1
     ORDER BY u.nombrecompleto, t.DiaSemana, t.HoraInicio`
  );

  return filas;
}

// Obtener los turnos de un día para generar horarios.
async function listarTurnosPorDia(
  diaSemana,
  idVeterinario = null,
  cx = pool
) {
  const [filas] = await cx.query(
    `SELECT
       v.idVeterinario,
       u.nombrecompleto AS nombreVeterinario,
       t.idTurno,
       t.HoraInicio AS horaInicio,
       t.HoraFin AS horaFin
     FROM Turno_del_Veterinario t
     INNER JOIN Veterinario v ON v.idVeterinario = t.idVeterinario
     INNER JOIN Usuario u ON u.idUsuario = v.idUsuario
     WHERE t.DiaSemana = :diaSemana
       AND t.EstadoAusencia = 0
       AND u.Estado = 1
       AND (
         :idVeterinario IS NULL
         OR v.idVeterinario = :idVeterinario
       )
     ORDER BY t.HoraInicio, u.nombrecompleto`,
    { diaSemana, idVeterinario }
  );

  return filas;
}

// Obtener las citas de un veterinario para una fecha.
async function listarCitasDelDia(idVeterinario, fecha, cx = pool) {
  const [filas] = await cx.query(
    `SELECT
       c.idCita,
       c.Hora AS hora,
       s.DuracionEstimada AS duracion
     FROM Cita c
     INNER JOIN Servicio s ON s.idServicio = c.idServicio
     WHERE c.idVeterinario = :idVeterinario
       AND c.Fecha = :fecha
       AND c.Estado NOT IN ('Cancelada', 'No presentada')
     ORDER BY c.Hora`,
    { idVeterinario, fecha }
  );

  return filas;
}

// Consultar una mascota comprobando su propietario actual.
async function buscarMascotaPropia(idPaciente, idPropietario, cx = pool) {
  const [filas] = await cx.query(
    `SELECT idPaciente, idPropietario, Nombre AS nombre
       FROM Paciente
      WHERE idPaciente = :idPaciente
        AND idPropietario = :idPropietario
      LIMIT 1`,
    { idPaciente, idPropietario }
  );

  return filas[0] || null;
}

// Consultar un servicio activo.
async function buscarServicioActivo(idServicio, cx = pool) {
  const [filas] = await cx.query(
    `SELECT idServicio, DuracionEstimada
       FROM Servicio
      WHERE idServicio = :idServicio
        AND Activo = 1
      LIMIT 1`,
    { idServicio }
  );

  return filas[0] || null;
}

// Consultar un turno vigente de un veterinario.
async function buscarTurno(idVeterinario, diaSemana, cx = pool) {
  const [filas] = await cx.query(
    `SELECT idTurno, HoraInicio, HoraFin
       FROM Turno_del_Veterinario
      WHERE idVeterinario = :idVeterinario
        AND DiaSemana = :diaSemana
        AND EstadoAusencia = 0
      ORDER BY HoraInicio
      LIMIT 1`,
    { idVeterinario, diaSemana }
  );

  return filas[0] || null;
}

// Comprobar que no exista otra cita que se cruce con el horario.
async function existeCruceDeCita(
  idVeterinario,
  fecha,
  horaInicio,
  horaFin,
  cx = pool,
  excluirIdCita = null
) {
  const [filas] = await cx.query(
    `SELECT 1
       FROM Cita c
       INNER JOIN Servicio s ON s.idServicio = c.idServicio
      WHERE c.idVeterinario = :idVeterinario
        AND c.Fecha = :fecha
        AND c.Estado NOT IN ('Cancelada', 'No presentada')
        AND (
          :excluirIdCita IS NULL
          OR c.idCita <> :excluirIdCita
        )
        AND :horaInicio < ADDTIME(
          c.Hora,
          SEC_TO_TIME(s.DuracionEstimada * 60)
        )
        AND c.Hora < :horaFin
      LIMIT 1`,
    {
      idVeterinario,
      fecha,
      horaInicio,
      horaFin,
      excluirIdCita
    }
  );

  return filas.length > 0;
}

// Registrar una solicitud de cita.
async function crearSolicitud(datos, cx = pool) {
  const [resultado] = await cx.query(
    `INSERT INTO Cita (
       idPaciente,
       idPropietario,
       idVeterinario,
       idServicio,
       Fecha,
       Hora,
       Motivo,
       Estado
     ) VALUES (
       :idPaciente,
       :idPropietario,
       :idVeterinario,
       :idServicio,
       :fecha,
       :hora,
       :motivo,
       'Solicitada'
     )`,
    datos
  );

  return resultado.insertId;
}

// Buscar una cita que pertenezca al propietario.
async function buscarCitaPropia(idCita, idPropietario, cx = pool) {
  const [filas] = await cx.query(
    `SELECT
       c.idCita,
       c.idPaciente,
       c.idVeterinario,
       c.idServicio,
       c.Fecha AS fecha,
       c.Hora AS hora,
       c.Motivo AS motivo,
       c.Estado AS estado
     FROM Cita c
     WHERE c.idCita = :idCita
       AND c.idPropietario = :idPropietario
     LIMIT 1`,
    { idCita, idPropietario }
  );

  return filas[0] || null;
}

// Actualizar los datos de una cita del propietario.
async function actualizarCita(idCita, idPropietario, datos, cx = pool) {
  const [resultado] = await cx.query(
    `UPDATE Cita
        SET idPaciente = :idPaciente,
            idVeterinario = :idVeterinario,
            idServicio = :idServicio,
            Fecha = :fecha,
            Hora = :hora,
            Motivo = :motivo
      WHERE idCita = :idCita
        AND idPropietario = :idPropietario
        AND Estado IN ('Solicitada', 'Confirmada')`,
    {
      idCita,
      idPropietario,
      ...datos
    }
  );

  return resultado.affectedRows > 0;
}

// Cancelar una cita del propietario.
async function cancelarCita(idCita, idPropietario, cx = pool) {
  const [resultado] = await cx.query(
    `UPDATE Cita
        SET Estado = 'Cancelada'
      WHERE idCita = :idCita
        AND idPropietario = :idPropietario
        AND Estado IN ('Solicitada', 'Confirmada')`,
    { idCita, idPropietario }
  );

  return resultado.affectedRows > 0;
}

module.exports = {
  obtenerIdPropietario,
  listarMisCitas,
  listarMascotas,
  listarServiciosActivos,
  listarTurnosDisponibles,
  listarTurnosPorDia,
  listarCitasDelDia,
  buscarMascotaPropia,
  buscarServicioActivo,
  buscarTurno,
  existeCruceDeCita,
  crearSolicitud,
  buscarCitaPropia,
  actualizarCita,
  cancelarCita
};
