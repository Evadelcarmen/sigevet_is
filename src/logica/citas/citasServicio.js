'use strict';
// Servicio de citas (modulo D). Cada operacion completa corre en UNA transaccion: guarda la cita,
// escribe la bitacora y encola el aviso. Si algo falla, no se guarda nada (RNF-20).
//
// Contrato con E: cambiarEstado(idCita, estado, usuario, cx). Si se pasa `cx`, participa en la
// transaccion de quien llama (por ejemplo al finalizar una consulta); si no, abre la suya.
//
// `usuario` es el de la sesion: { idUsuario, rol }.
// `opciones` (todas opcionales): { turnos, ahora, motivo, ... }. `turnos` sirve mientras B no publique
// administracion.turnos; `ahora` permite probar con una hora fija (en produccion es la del servidor).
const { ejecutar } = require('../../datos/unidadDeTrabajo');
const citasRepo = require('../../datos/repositorios/citasRepositorio');
const bitacora = require('../seguridad/bitacoraServicio');
const notificaciones = require('../notificaciones/notificacionesServicio');
const MENSAJES = require('../../config/mensajes');
const { ROLES } = require('../../config/roles');
const transiciones = require('../estados/transiciones');
const disponibilidadSrv = require('./disponibilidadServicio');
const { MENSAJES: MSG_DISPONIBILIDAD } = require('./disponibilidad');

const { ESTADO, ESTADOS_ACTIVOS } = transiciones;

const EVENTO = Object.freeze({
  CREACION: 'Creación de Cita',
  MODIFICACION: 'Modificación de Cita',
  CANCELACION: 'Cancelación de Cita',
  REASIGNACION: 'Reasignación de Cita',
});

// Textos de UI-10 a UI-14 del diseno (los tres ultimos de TEXTOS vienen del documento de interfaces).
const TEXTOS = Object.freeze({
  CITA_NO_EXISTE: 'La cita no existe.',
  MASCOTA_NO_EXISTE: 'La mascota no existe.',
  SERVICIO_NO_DISPONIBLE: 'El servicio seleccionado no está disponible.',
  REASIGNAR_SOLO_FUTURAS: 'Solo se pueden reasignar citas futuras.',
  MISMO_VETERINARIO: 'Seleccione un veterinario distinto al asignado actualmente.',
  SIN_CITAS: 'Seleccione al menos una cita.',
  HORARIO_YA_NO_DISPONIBLE: 'El horario solicitado ya no se encuentra disponible.',
  NUEVO_HORARIO_NO_DISPONIBLE: 'El nuevo horario seleccionado no está disponible.',
  MEDICO_DESTINO_SIN_DISPONIBILIDAD: 'El médico destino no cuenta con disponibilidad en el horario de las citas seleccionadas.',
});

// El diseno no define cuantos dias adelante es "revision proxima".
const DIAS_REVISION_PROXIMA = 30;
// Mexico no usa horario de verano desde 2022: la Ciudad de Mexico es UTC-6 todo el ano.
const DESFASE_MX_MS = 6 * 60 * 60 * 1000;

function falla(mensaje, status = 400) { const e = new Error(mensaje); e.status = status; return e; }

// Con `cx` participa en la transaccion de quien llama; sin `cx` abre una propia.
const conTransaccion = (cx, trabajo) => (cx ? trabajo(cx) : ejecutar(trabajo));

function exigirRol(usuario, ...permitidos) {
  if (!usuario || !permitidos.includes(usuario.rol)) throw falla(MENSAJES.ACCESO_DENEGADO, 403);
}

// Que propietario y/o veterinario es la persona de la sesion.
async function identidadDe(usuario, cx) {
  const ident = await citasRepo.identidadDeUsuario(usuario.idUsuario, cx);
  return {
    idPropietario: ident && ident.idPropietario != null ? ident.idPropietario : null,
    idVeterinario: ident && ident.idVeterinario != null ? ident.idVeterinario : null,
  };
}

const fechaHoyMx = (ahora) => new Date(ahora.getTime() - DESFASE_MX_MS).toISOString().slice(0, 10);

function sumarDias(fechaISO, dias) {
  const [anio, mes, dia] = fechaISO.split('-').map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia + dias)).toISOString().slice(0, 10);
}

async function cargarCita(idCita, cx) {
  const cita = await citasRepo.buscarPorId(idCita, cx);
  if (!cita) throw falla(TEXTOS.CITA_NO_EXISTE, 404);
  return cita;
}

function exigirCitaActiva(cita, accion) {
  if (!ESTADOS_ACTIVOS.includes(cita.Estado)) {
    throw falla(`No es posible ${accion} una cita en estado ${cita.Estado}.`, 409);
  }
}

// Revisa turno, traslapes y, dentro de la transaccion, bloquea las filas para evitar dobles reservas.
// mensaje: texto de UI que reemplaza al generico de disponibilidad.js.
async function exigirHorarioLibre({ idVeterinario, fecha, hora, duracion, idCitaExcluir, mensaje }, cx, opciones) {
  const r = await disponibilidadSrv.validarHorarioCita({
    idVeterinario, fecha, hora, duracion, idCitaExcluir, turnos: opciones.turnos, cx, ahora: opciones.ahora,
  });
  if (!r.ok) throw falla(mensaje || r.mensaje, 409);
  const choques = await citasRepo.buscarTraslape({ idVeterinario, fecha, hora, duracion, idCitaExcluir, bloquear: true }, cx);
  if (choques.length) throw falla(mensaje || MSG_DISPONIBILIDAD.NO_DISPONIBLE, 409);
}

function tipoDeAviso(cita, estadoNuevo, usuario) {
  if (estadoNuevo === ESTADO.CONFIRMADA) return notificaciones.TIPO.CITA_CONFIRMADA;
  if (estadoNuevo === ESTADO.CANCELADA) {
    const esRechazo = cita.Estado === ESTADO.SOLICITADA && usuario.rol === ROLES.RECEPCIONISTA;
    return esRechazo ? notificaciones.TIPO.CITA_RECHAZADA : notificaciones.TIPO.CITA_CANCELADA;
  }
  return null;
}

// UI-10. datos: { idPaciente, idServicio, idVeterinario, fecha, hora, motivo }.
// Recepcionista: nace Confirmada. Propietario: nace Solicitada y solo para sus mascotas.
async function solicitarCita(datos, usuario, cx, opciones = {}) {
  exigirRol(usuario, ROLES.RECEPCIONISTA, ROLES.PROPIETARIO);
  return conTransaccion(cx, async (c) => {
    const paciente = await citasRepo.buscarPacienteBasico(Number(datos.idPaciente), c);
    if (!paciente) throw falla(TEXTOS.MASCOTA_NO_EXISTE, 404);
    if (usuario.rol === ROLES.PROPIETARIO) {
      const ident = await identidadDe(usuario, c);
      if (ident.idPropietario === null || ident.idPropietario !== paciente.idPropietario) {
        throw falla(MENSAJES.ACCESO_DENEGADO, 403);
      }
    }
    const servicio = await citasRepo.buscarServicio(Number(datos.idServicio), c);
    if (!servicio || !servicio.activo) throw falla(TEXTOS.SERVICIO_NO_DISPONIBLE, 400);

    const idVeterinario = Number(datos.idVeterinario);
    const hora = String(datos.hora).slice(0, 5);
    await exigirHorarioLibre({ idVeterinario, fecha: datos.fecha, hora, duracion: servicio.duracion }, c, opciones);

    const estado = transiciones.estadoInicial(usuario.rol);
    const idCita = await citasRepo.crear({
      idPaciente: paciente.idPaciente,
      idPropietario: paciente.idPropietario,
      idVeterinario,
      idServicio: servicio.idServicio,
      fecha: datos.fecha,
      hora,
      motivo: datos.motivo,
      estado,
    }, c);

    await bitacora.registrar({
      idUsuario: usuario.idUsuario,
      tipoEvento: EVENTO.CREACION,
      entidadAfectada: 'Cita',
      descripcion: `Cita idCita=${idCita} creada en estado ${estado} para ${datos.fecha} ${hora}`,
    }, c);

    if (estado === ESTADO.CONFIRMADA) {
      await notificaciones.encolar({
        idPropietario: paciente.idPropietario, idCita, tipo: notificaciones.TIPO.CITA_CONFIRMADA,
      }, c);
    }
    return idCita;
  });
}

// UI-09, UI-11, UI-12 y modulo de clinica (E): confirmar, rechazar, cancelar, llegada, no presentada,
// iniciar y finalizar atencion. opciones: { motivo, turnos, ahora }.
async function cambiarEstado(idCita, estado, usuario, cx, opciones = {}) {
  const ahora = opciones.ahora || new Date();
  return conTransaccion(cx, async (c) => {
    const cita = await cargarCita(idCita, c);
    const ident = await identidadDe(usuario, c);

    const validacion = transiciones.validarTransicion({
      estadoActual: cita.Estado,
      estadoNuevo: estado,
      rol: usuario.rol,
      cita: { Fecha: cita.Fecha, Hora: cita.Hora },
      ahora,
      esDueno: ident.idPropietario !== null && ident.idPropietario === cita.idPropietario,
      esVeterinarioAsignado: ident.idVeterinario !== null && ident.idVeterinario === cita.idVeterinario,
      motivo: opciones.motivo,
    });
    if (!validacion.ok) {
      let status = 409;
      if (validacion.mensaje === transiciones.MENSAJES.SIN_PERMISO) status = 403;
      if (validacion.mensaje === transiciones.MENSAJES.MOTIVO_REQUERIDO) status = 400;
      throw falla(validacion.mensaje, status);
    }

    // Al confirmar una solicitud se vuelve a comprobar que el horario siga libre (UI-12).
    if (estado === ESTADO.CONFIRMADA) {
      await exigirHorarioLibre({
        idVeterinario: cita.idVeterinario, fecha: cita.Fecha, hora: cita.Hora, duracion: cita.duracion,
        idCitaExcluir: idCita, mensaje: TEXTOS.HORARIO_YA_NO_DISPONIBLE,
      }, c, { turnos: opciones.turnos, ahora: opciones.ahora });
    }

    await citasRepo.cambiarEstado(idCita, estado, c);

    const motivo = String(opciones.motivo || '').trim().slice(0, 150);
    await bitacora.registrar({
      idUsuario: usuario.idUsuario,
      tipoEvento: estado === ESTADO.CANCELADA ? EVENTO.CANCELACION : EVENTO.MODIFICACION,
      entidadAfectada: 'Cita',
      descripcion: `Cita idCita=${idCita}: ${cita.Estado} a ${estado}${motivo ? `. Motivo: ${motivo}` : ''}`,
    }, c);

    const tipo = tipoDeAviso(cita, estado, usuario);
    if (tipo) await notificaciones.encolar({ idPropietario: cita.idPropietario, idCita, tipo }, c);

    return { estadoAnterior: cita.Estado, estadoNuevo: estado };
  });
}

// UI-11. cambios: { fecha, hora, idServicio, motivo } y, solo para Recepcion, idVeterinario.
// El propietario solo reprograma citas de sus mascotas (la regla de 24 horas es solo para cancelar).
async function modificar(idCita, cambios, usuario, cx, opciones = {}) {
  exigirRol(usuario, ROLES.RECEPCIONISTA, ROLES.PROPIETARIO);
  return conTransaccion(cx, async (c) => {
    const cita = await cargarCita(idCita, c);
    exigirCitaActiva(cita, 'modificar');
    if (usuario.rol === ROLES.PROPIETARIO) {
      const ident = await identidadDe(usuario, c);
      if (ident.idPropietario === null || ident.idPropietario !== cita.idPropietario) {
        throw falla(MENSAJES.ACCESO_DENEGADO, 403);
      }
    }

    const idVeterinario = usuario.rol === ROLES.RECEPCIONISTA && cambios.idVeterinario
      ? Number(cambios.idVeterinario) : cita.idVeterinario;
    const fecha = cambios.fecha || cita.Fecha;
    const hora = cambios.hora ? String(cambios.hora).slice(0, 5) : cita.Hora;
    const idServicio = cambios.idServicio ? Number(cambios.idServicio) : cita.idServicio;
    const motivo = cambios.motivo || cita.Motivo;

    let duracion = cita.duracion;
    if (idServicio !== cita.idServicio) {
      const servicio = await citasRepo.buscarServicio(idServicio, c);
      if (!servicio || !servicio.activo) throw falla(TEXTOS.SERVICIO_NO_DISPONIBLE, 400);
      duracion = servicio.duracion;
    }

    await exigirHorarioLibre({
      idVeterinario, fecha, hora, duracion, idCitaExcluir: idCita, mensaje: TEXTOS.NUEVO_HORARIO_NO_DISPONIBLE,
    }, c, opciones);

    await citasRepo.modificar(idCita, { fecha, hora, idServicio, motivo }, c);
    const cambioVeterinario = idVeterinario !== cita.idVeterinario;
    if (cambioVeterinario) await citasRepo.reasignar(idCita, idVeterinario, c);

    await bitacora.registrar({
      idUsuario: usuario.idUsuario,
      tipoEvento: EVENTO.MODIFICACION,
      entidadAfectada: 'Cita',
      descripcion: `Cita idCita=${idCita} reprogramada de ${cita.Fecha} ${cita.Hora} a ${fecha} ${hora}`
        + (cambioVeterinario ? `; idVeterinario ${cita.idVeterinario} a ${idVeterinario}` : ''),
    }, c);
    await notificaciones.encolar({
      idPropietario: cita.idPropietario, idCita, tipo: notificaciones.TIPO.CITA_MODIFICADA,
    }, c);
    return true;
  });
}

// UI-13. Solo Recepcion. Conserva fecha y hora; el veterinario destino debe tener turno y estar libre.
async function reasignar(idCita, idVeterinario, usuario, cx, opciones = {}) {
  exigirRol(usuario, ROLES.RECEPCIONISTA);
  const idNuevo = Number(idVeterinario);
  const ahora = opciones.ahora || new Date();
  return conTransaccion(cx, async (c) => {
    const cita = await cargarCita(idCita, c);
    exigirCitaActiva(cita, 'reasignar');
    if (!(transiciones.inicioDeCita(cita) > ahora)) throw falla(TEXTOS.REASIGNAR_SOLO_FUTURAS, 409);
    if (idNuevo === cita.idVeterinario) throw falla(TEXTOS.MISMO_VETERINARIO, 400);

    await exigirHorarioLibre({
      idVeterinario: idNuevo, fecha: cita.Fecha, hora: cita.Hora, duracion: cita.duracion,
      mensaje: TEXTOS.MEDICO_DESTINO_SIN_DISPONIBILIDAD,
    }, c, { turnos: opciones.turnos, ahora });

    await citasRepo.reasignar(idCita, idNuevo, c);
    await bitacora.registrar({
      idUsuario: usuario.idUsuario,
      tipoEvento: EVENTO.REASIGNACION,
      entidadAfectada: 'Cita',
      descripcion: `Cita idCita=${idCita} reasignada del veterinario idVeterinario=${cita.idVeterinario} al idVeterinario=${idNuevo}`,
    }, c);
    await notificaciones.encolar({
      idPropietario: cita.idPropietario, idCita, tipo: notificaciones.TIPO.CITA_MODIFICADA,
    }, c);
    return true;
  });
}

// UI-13 con varias citas: todas o ninguna (una sola transaccion).
async function reasignarVarias(idsCita, idVeterinario, usuario, cx, opciones = {}) {
  exigirRol(usuario, ROLES.RECEPCIONISTA);
  if (!Array.isArray(idsCita) || idsCita.length === 0) throw falla(TEXTOS.SIN_CITAS, 400);
  return conTransaccion(cx, async (c) => {
    for (const idCita of idsCita) {
      await reasignar(idCita, idVeterinario, usuario, c, opciones);
    }
    return idsCita.length;
  });
}

// UI-14. Solo lectura, solo Recepcion. Nunca devuelve signos, diagnosticos ni tratamientos.
// opciones: { estado: 'proxima' | 'vencida', hasta: 'AAAA-MM-DD', ahora }
async function listarRevisiones(usuario, cx, opciones = {}) {
  exigirRol(usuario, ROLES.RECEPCIONISTA);
  const ahora = opciones.ahora || new Date();
  const hoy = fechaHoyMx(ahora);
  const hasta = opciones.hasta || sumarDias(hoy, DIAS_REVISION_PROXIMA);

  const filas = await citasRepo.listarRevisionesPendientes({ hasta }, cx);
  const lista = filas.map((f) => ({
    idPaciente: f.idPaciente,
    idPropietario: f.idPropietario,
    paciente: f.paciente,
    propietario: f.propietario,
    fechaSugerida: f.FechaSugeridaRevision,
    vencida: f.FechaSugeridaRevision < hoy,
  }));
  if (opciones.estado === 'vencida') return lista.filter((r) => r.vencida);
  if (opciones.estado === 'proxima') return lista.filter((r) => !r.vencida);
  return lista;
}

module.exports = {
  EVENTO,
  TEXTOS,
  DIAS_REVISION_PROXIMA,
  solicitarCita,
  cambiarEstado,
  modificar,
  reasignar,
  reasignarVarias,
  listarRevisiones,
};