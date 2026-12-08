
'use strict';

const { ejecutar } = require('../../datos/unidadDeTrabajo');
const citasRepositorio = require('../../datos/repositorios/citasPropietarioRepositorio');
const { ROLES } = require('../../config/roles');

const ESTADOS_MODIFICABLES = ['Solicitada', 'Confirmada'];

function crearError(mensaje, status = 400) {
  const error = new Error(mensaje);
  error.status = status;
  return error;
}

function validarPropietario(actor) {
  if (
    !actor ||
    !Number.isInteger(Number(actor.idUsuario)) ||
    Number(actor.idUsuario) <= 0 ||
    actor.rol !== ROLES.PROPIETARIO
  ) {
    throw crearError(
      'No tienes autorización para realizar esta operación.',
      403
    );
  }

  return Number(actor.idUsuario);
}

function validarIdCita(idCita) {
  const id = Number(idCita);

  if (!Number.isInteger(id) || id <= 0) {
    throw crearError('La cita seleccionada no es válida.');
  }

  return id;
}

function fechaValida(fecha) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;

  const [anio, mes, dia] = fecha.split('-').map(Number);
  const valor = new Date(anio, mes - 1, dia);

  return valor.getFullYear() === anio &&
    valor.getMonth() === mes - 1 &&
    valor.getDate() === dia;
}

function fechaLocalActual() {
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const dia = String(hoy.getDate()).padStart(2, '0');

  return `${anio}-${mes}-${dia}`;
}

function diaSemana(fecha) {
  const [anio, mes, dia] = fecha.split('-').map(Number);

  const dias = [
    'Domingo',
    'Lunes',
    'Martes',
    'Miércoles',
    'Jueves',
    'Viernes',
    'Sábado'
  ];

  return dias[new Date(anio, mes - 1, dia).getDay()];
}

function horaEnMinutos(hora) {
  const [h, m] = String(hora).slice(0, 5).split(':').map(Number);
  return h * 60 + m;
}

function minutosEnHora(minutos) {
  const horas = String(Math.floor(minutos / 60)).padStart(2, '0');
  const minutosRestantes = String(minutos % 60).padStart(2, '0');

  return `${horas}:${minutosRestantes}`;
}

function sumarMinutos(hora, minutos) {
  const total = horaEnMinutos(hora) + Number(minutos);

  if (total >= 1440) return null;

  return minutosEnHora(total);
}

function validarFechaSeleccionada(fecha) {
  if (!fechaValida(fecha)) {
    throw crearError('Selecciona una fecha válida.');
  }

  if (fecha < fechaLocalActual()) {
    throw crearError('No puedes seleccionar una fecha pasada.');
  }
}

function validarEntrada(entrada) {
  const idPaciente = Number(entrada.idPaciente);
  const idServicio = Number(entrada.idServicio);

  const valorVeterinario = String(
    entrada.idVeterinario ?? ''
  ).trim();

  const idVeterinario = valorVeterinario === '' ||
    valorVeterinario.toLowerCase() === 'cualquiera'
      ? null
      : Number(valorVeterinario);

  const fecha = String(entrada.fecha || '').trim();
  const hora = String(entrada.hora || '').trim();
  const motivo = String(entrada.motivo || '').trim();

  if (
    !Number.isInteger(idPaciente) || idPaciente <= 0 ||
    !Number.isInteger(idServicio) || idServicio <= 0 ||
    (
      idVeterinario !== null &&
      (!Number.isInteger(idVeterinario) || idVeterinario <= 0)
    )
  ) {
    throw crearError(
      'Selecciona una mascota y un servicio válidos.'
    );
  }

  validarFechaSeleccionada(fecha);

  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(hora)) {
    throw crearError('Selecciona una hora válida.');
  }

  if (!motivo || motivo.length > 255) {
    throw crearError(
      'El motivo es obligatorio y no debe superar los 255 caracteres.'
    );
  }

  return {
    idPaciente,
    idServicio,
    idVeterinario,
    fecha,
    hora,
    horaNormalizada: `${hora}:00`,
    motivo
  };
}

// Comprobar si una hora todavía es futura.
function horaFutura(fecha, hora) {
  if (fecha !== fechaLocalActual()) return true;

  const ahora = new Date();
  const minutosActuales = ahora.getHours() * 60 + ahora.getMinutes();

  return horaEnMinutos(hora) > minutosActuales;
}

// Consultar los horarios disponibles de una fecha y servicio.
async function calcularHorarios(datos, cx = null) {
  const servicio = await citasRepositorio.buscarServicioActivo(
    datos.idServicio,
    cx || undefined
  );

  if (!servicio) {
    throw crearError('El servicio seleccionado no está disponible.');
  }

  const duracion = Number(servicio.DuracionEstimada);

  if (!Number.isInteger(duracion) || duracion <= 0) {
    throw crearError('La duración del servicio no es válida.');
  }

  const turnos = await citasRepositorio.listarTurnosPorDia(
    diaSemana(datos.fecha),
    datos.idVeterinario,
    cx || undefined
  );

  const horarios = [];

  for (const turno of turnos) {
    const citas = await citasRepositorio.listarCitasDelDia(
      turno.idVeterinario,
      datos.fecha,
      cx || undefined
    );

    const inicioTurno = horaEnMinutos(turno.horaInicio);
    const finTurno = horaEnMinutos(turno.horaFin);

    for (
      let inicio = inicioTurno;
      inicio + duracion <= finTurno;
      inicio += 30
    ) {
      const fin = inicio + duracion;
      const hora = minutosEnHora(inicio);
      const horaFin = minutosEnHora(fin);

      if (!horaFutura(datos.fecha, hora)) continue;

      const ocupado = citas.some(cita => {
        const inicioCita = horaEnMinutos(cita.hora);
        const finCita = inicioCita + Number(cita.duracion);

        return inicio < finCita && inicioCita < fin;
      });

      if (ocupado) continue;

      horarios.push({
        hora,
        horaFin,
        idVeterinario: turno.idVeterinario,
        nombreVeterinario: turno.nombreVeterinario
      });
    }
  }

  return horarios.sort((a, b) => {
    const diferencia = horaEnMinutos(a.hora) - horaEnMinutos(b.hora);

    if (diferencia !== 0) return diferencia;

    return String(a.nombreVeterinario).localeCompare(
      String(b.nombreVeterinario)
    );
  });
}

// Validar mascota, servicio, turno y disponibilidad antes de guardar.
async function validarDisponibilidad(
  datos,
  idPropietario,
  cx,
  idCita = null
) {
  const mascota = await citasRepositorio.buscarMascotaPropia(
    datos.idPaciente,
    idPropietario,
    cx
  );

  if (!mascota) {
    throw crearError(
      'La mascota seleccionada no pertenece a tu cuenta.',
      403
    );
  }

  const servicio = await citasRepositorio.buscarServicioActivo(
    datos.idServicio,
    cx
  );

  if (!servicio) {
    throw crearError('El servicio seleccionado no está disponible.');
  }

  const horarios = await calcularHorarios({
    fecha: datos.fecha,
    idServicio: datos.idServicio,
    idVeterinario: datos.idVeterinario
  }, cx);

  const horario = horarios.find(
    h => h.hora === datos.hora
  );

  if (!horario) {
    throw crearError(
      'El horario seleccionado ya no está disponible; elija otro.',
      409
    );
  }

  // Segunda comprobación directa antes de registrar.
  const horaFin = sumarMinutos(
    datos.horaNormalizada,
    Number(servicio.DuracionEstimada)
  );

  const hayCruce = await citasRepositorio.existeCruceDeCita(
    horario.idVeterinario,
    datos.fecha,
    datos.horaNormalizada,
    `${horaFin}:00`,
    cx,
    idCita
  );

  if (hayCruce) {
    throw crearError(
      'El horario seleccionado ya no está disponible; elija otro.',
      409
    );
  }

  return horario.idVeterinario;
}

async function obtenerMisCitas(actor) {
  const idUsuario = validarPropietario(actor);

  const idPropietario = await citasRepositorio.obtenerIdPropietario(
    idUsuario
  );

  if (!idPropietario) {
    throw crearError(
      'No se encontró el registro de propietario de tu cuenta.',
      404
    );
  }

  return citasRepositorio.listarMisCitas(idPropietario);
}

async function obtenerDatosSolicitud(actor) {
  const idUsuario = validarPropietario(actor);

  const idPropietario = await citasRepositorio.obtenerIdPropietario(
    idUsuario
  );

  if (!idPropietario) {
    throw crearError(
      'No se encontró el registro de propietario de tu cuenta.',
      404
    );
  }

  const [mascotas, servicios, turnos] = await Promise.all([
    citasRepositorio.listarMascotas(idPropietario),
    citasRepositorio.listarServiciosActivos(),
    citasRepositorio.listarTurnosDisponibles()
  ]);

  return { mascotas, servicios, turnos };
}

// Consultar horarios mediante la ruta dinámica.
async function obtenerHorariosDisponibles(actor, entrada) {
  validarPropietario(actor);

  const fecha = String(entrada.fecha || '').trim();
  const idServicio = Number(entrada.idServicio);

  const valorVeterinario = String(
    entrada.idVeterinario ?? ''
  ).trim();

  const idVeterinario = valorVeterinario === '' ||
    valorVeterinario.toLowerCase() === 'cualquiera'
      ? null
      : Number(valorVeterinario);

  validarFechaSeleccionada(fecha);

  if (!Number.isInteger(idServicio) || idServicio <= 0) {
    throw crearError('Selecciona un servicio válido.');
  }

  if (
    idVeterinario !== null &&
    (!Number.isInteger(idVeterinario) || idVeterinario <= 0)
  ) {
    throw crearError('Selecciona un veterinario válido.');
  }

  const horarios = await calcularHorarios({
    fecha,
    idServicio,
    idVeterinario
  });

  return horarios;
}

async function obtenerDatosModificacion(actor, idCita) {
  const idUsuario = validarPropietario(actor);
  const id = validarIdCita(idCita);

  const idPropietario = await citasRepositorio.obtenerIdPropietario(
    idUsuario
  );

  if (!idPropietario) {
    throw crearError(
      'No se encontró el registro de propietario de tu cuenta.',
      404
    );
  }

  const cita = await citasRepositorio.buscarCitaPropia(
    id,
    idPropietario
  );

  if (!cita) {
    throw crearError('No se encontró la cita solicitada.', 404);
  }

  if (!ESTADOS_MODIFICABLES.includes(cita.estado)) {
    throw crearError(
      'Esta cita ya no se puede modificar.',
      400
    );
  }

  const datos = await obtenerDatosSolicitud(actor);

  return {
    ...datos,
    cita
  };
}

async function solicitarCita(actor, entrada) {
  const idUsuario = validarPropietario(actor);
  const datos = validarEntrada(entrada);

  const idCita = await ejecutar(async cx => {
    const idPropietario = await citasRepositorio.obtenerIdPropietario(
      idUsuario,
      cx
    );

    if (!idPropietario) {
      throw crearError(
        'No se encontró tu registro de propietario.',
        404
      );
    }

    const idVeterinario = await validarDisponibilidad(
      datos,
      idPropietario,
      cx
    );

    return citasRepositorio.crearSolicitud({
      idPaciente: datos.idPaciente,
      idPropietario,
      idVeterinario,
      idServicio: datos.idServicio,
      fecha: datos.fecha,
      hora: datos.horaNormalizada,
      motivo: datos.motivo
    }, cx);
  });

  return {
    idCita,
    mensaje: 'Solicitud de cita registrada correctamente'
  };
}

async function modificarCita(actor, idCita, entrada) {
  const idUsuario = validarPropietario(actor);
  const id = validarIdCita(idCita);
  const datos = validarEntrada(entrada);

  await ejecutar(async cx => {
    const idPropietario = await citasRepositorio.obtenerIdPropietario(
      idUsuario,
      cx
    );

    if (!idPropietario) {
      throw crearError(
        'No se encontró tu registro de propietario.',
        404
      );
    }

    const cita = await citasRepositorio.buscarCitaPropia(
      id,
      idPropietario,
      cx
    );

    if (!cita) {
      throw crearError('No se encontró la cita solicitada.', 404);
    }

    if (!ESTADOS_MODIFICABLES.includes(cita.estado)) {
      throw crearError(
        'Esta cita ya no se puede modificar.',
        400
      );
    }

    const idVeterinario = await validarDisponibilidad(
      datos,
      idPropietario,
      cx,
      id
    );

    const actualizada = await citasRepositorio.actualizarCita(
      id,
      idPropietario,
      {
        idPaciente: datos.idPaciente,
        idVeterinario,
        idServicio: datos.idServicio,
        fecha: datos.fecha,
        hora: datos.horaNormalizada,
        motivo: datos.motivo
      },
      cx
    );

    if (!actualizada) {
      throw crearError(
        'No fue posible modificar la cita. Actualiza la página e inténtalo nuevamente.',
        409
      );
    }
  });

  return {
    mensaje: 'La cita se modificó correctamente.'
  };
}

async function cancelarCita(actor, idCita) {
  const idUsuario = validarPropietario(actor);
  const id = validarIdCita(idCita);

  await ejecutar(async cx => {
    const idPropietario = await citasRepositorio.obtenerIdPropietario(
      idUsuario,
      cx
    );

    if (!idPropietario) {
      throw crearError(
        'No se encontró el registro de propietario de tu cuenta.',
        404
      );
    }

    const cita = await citasRepositorio.buscarCitaPropia(
      id,
      idPropietario,
      cx
    );

    if (!cita) {
      throw crearError('No se encontró la cita solicitada.', 404);
    }

    if (!ESTADOS_MODIFICABLES.includes(cita.estado)) {
      throw crearError(
        'Esta cita ya no se puede cancelar.',
        400
      );
    }

    const cancelada = await citasRepositorio.cancelarCita(
      id,
      idPropietario,
      cx
    );

    if (!cancelada) {
      throw crearError(
        'No fue posible cancelar la cita. Actualiza la página e inténtalo nuevamente.',
        409
      );
    }
  });

  return {
    mensaje: 'La cita se canceló correctamente.'
  };
}

module.exports = {
  obtenerMisCitas,
  obtenerDatosSolicitud,
  obtenerHorariosDisponibles,
  obtenerDatosModificacion,
  solicitarCita,
  modificarCita,
  cancelarCita
};
