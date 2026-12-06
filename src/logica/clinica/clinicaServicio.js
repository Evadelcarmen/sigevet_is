'use strict';
// Reglas del modulo clinico (UI-17 a UI-22 y UI-25).
const repo = require('../../datos/repositorios/clinicaRepositorio');
const { ejecutar } = require('../../datos/unidadDeTrabajo');
const bitacora = require('../seguridad/bitacoraServicio');
const estadosCita = require('./estadosCita');
const MSG = require('./mensajes');
const { ESTADO, CAMPOS, empaquetar, desempaquetar, valorVigente } = require('./enmiendas');
const u = require('./util');

const HORAS_CORRECCION_DIRECTA = 24;
const DIAS_AVISO_REFUERZO = 30;
const MAX_TEXTO = 5000;

async function veterinarioDe(usuario) {
  const v = await repo.veterinarioPorUsuario(usuario.idUsuario);
  if (!v) throw u.falla('Su cuenta no tiene un perfil de médico veterinario. Contacte al administrador.', 403);
  return v.idVeterinario;
}

async function paciente(idPaciente) {
  const id = u.entero(idPaciente);
  const p = id && await repo.pacienteConExpediente(id);
  if (!p) throw u.falla('Paciente no encontrado.', 404);
  if (!p.idExpediente) throw u.falla('El paciente no tiene expediente clínico. Solicite a Recepción que revise su registro.', 409);
  return p;
}

function limitar(valor, nombre, max = MAX_TEXTO) {
  const t = u.texto(valor);
  if (t.length > max) throw u.falla(`El campo "${nombre}" admite máximo ${max} caracteres.`);
  return t;
}

function validarPeso(valor) {
  const t = u.texto(valor).replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t) || n <= 0) throw u.falla('El peso debe ser un número en kilogramos entre 0.01 y 999.99.');
  return n;
}

// ---------- UI-17 Agenda ----------
async function agenda(usuario, fecha) {
  const idVeterinario = await veterinarioDe(usuario);
  const dia = u.esFecha(fecha) ? fecha : u.hoy();
  const citas = await repo.agendaDelDia(idVeterinario, dia);
  // La sala de espera siempre es la de hoy, aunque se consulte otra fecha.
  const deHoy = dia === u.hoy() ? citas : await repo.agendaDelDia(idVeterinario, u.hoy());
  return { fecha: dia, citas, enEspera: deHoy.filter((c) => c.Estado === 'En espera') };
}

async function iniciarAtencion(usuario, idCita) {
  const idVeterinario = await veterinarioDe(usuario);
  const id = u.entero(idCita);
  if (!id) throw u.falla('Cita no válida.');
  return ejecutar(async (cx) => {
    const cita = await repo.citaPorId(id, cx);
    if (!cita || cita.idVeterinario !== idVeterinario) throw u.falla('La cita no está asignada a usted.', 403);
    if (!await estadosCita.iniciarAtencion({ idCita: id, idVeterinario }, cx)) {
      throw u.falla("Solo se puede iniciar la atención de una cita 'En espera'.", 409);
    }
    await bitacora.registrar({
      idUsuario: usuario.idUsuario, tipoEvento: 'Modificación de Cita', entidadAfectada: 'Cita',
      descripcion: `Inicio de atención de cita idCita=${id}`,
    }, cx);
    return cita;
  });
}

// ---------- UI-18 y UI-19 ----------
function resumenVacunas(registros) {
  const ultimas = new Map(); // la cartilla viene de la mas reciente a la mas antigua
  registros.forEach((r) => { if (!ultimas.has(r.idVacuna)) ultimas.set(r.idVacuna, r); });
  const lista = [...ultimas.values()];
  const hoy = u.hoy();
  const limite = u.sumarDias(hoy, DIAS_AVISO_REFUERZO);
  return {
    vigentes: lista.filter((r) => !r.ProximaAplicacion || r.ProximaAplicacion >= hoy),
    vencidas: lista.filter((r) => r.ProximaAplicacion && r.ProximaAplicacion < hoy),
    proximas: lista.filter((r) => r.ProximaAplicacion && r.ProximaAplicacion >= hoy && r.ProximaAplicacion <= limite),
  };
}

async function consultasConDetalle(idExpediente) {
  const [consultas, enmiendas, servicios] = await Promise.all([
    repo.consultasDeExpediente(idExpediente),
    repo.enmiendasDeExpediente(idExpediente),
    repo.serviciosDeExpediente(idExpediente),
  ]);
  return consultas.map((c) => ({
    ...c,
    servicios: servicios.filter((s) => s.idConsulta === c.idConsulta).map((s) => s.Nombre),
    enmiendas: enmiendas.filter((e) => e.idConsulta === c.idConsulta)
      .map((e) => ({ ...e, ...desempaquetar(e.Justificacion) })),
  }));
}

async function resumen(idPaciente) {
  const p = await paciente(idPaciente);
  const [consultas, registros] = await Promise.all([consultasConDetalle(p.idExpediente), repo.cartilla(p.idPaciente)]);
  const ultima = consultas[0] || null;
  if (ultima) {
    ultima.vigente = {
      diagnostico: valorVigente(ultima, ultima.enmiendas, 'Diagnóstico'),
      revision: valorVigente(ultima, ultima.enmiendas, 'Fecha sugerida de revisión'),
    };
  }
  return { paciente: p, ultima, totalConsultas: consultas.length, vacunas: resumenVacunas(registros) };
}

async function historial(usuario, idPaciente, { tipo, desde, hasta, orden } = {}) {
  const idVeterinario = await veterinarioDe(usuario);
  const p = await paciente(idPaciente);
  const filtros = {
    tipo: ['consultas', 'vacunas', 'enmiendas'].includes(tipo) ? tipo : 'todo',
    desde: u.esFecha(desde) ? desde : '',
    hasta: u.esFecha(hasta) ? hasta : '',
    orden: orden === 'antiguos' ? 'antiguos' : 'recientes',
  };
  const [consultas, registros] = await Promise.all([consultasConDetalle(p.idExpediente), repo.cartilla(p.idPaciente)]);
  let eventos = [];
  consultas.forEach((c) => {
    eventos.push({ tipo: 'consultas', fecha: c.FechaHora, veterinario: c.veterinario, consulta: c, propia: c.idVeterinario === idVeterinario });
    c.enmiendas.forEach((e) => eventos.push({ tipo: 'enmiendas', fecha: e.FechaHora, veterinario: e.autor, enmienda: e, consulta: c }));
  });
  registros.forEach((r) => eventos.push({ tipo: 'vacunas', fecha: r.FechaAplicacion, veterinario: r.veterinario, vacuna: r }));
  eventos = eventos.filter((e) => {
    const dia = String(e.fecha).slice(0, 10);
    return (filtros.tipo === 'todo' || e.tipo === filtros.tipo)
      && (!filtros.desde || dia >= filtros.desde) && (!filtros.hasta || dia <= filtros.hasta);
  });
  const signo = filtros.orden === 'antiguos' ? 1 : -1;
  eventos.sort((a, b) => signo * String(a.fecha).localeCompare(String(b.fecha)));
  const pesajes = consultas.filter((c) => c.Peso !== null).map((c) => ({ fecha: c.FechaHora, peso: c.Peso }));
  return { paciente: p, eventos, filtros, pesajes, sinConsultas: consultas.length === 0 };
}

// ---------- UI-20 Registro de consulta ----------
async function prepararConsulta(usuario, idPaciente) {
  const idVeterinario = await veterinarioDe(usuario);
  const p = await paciente(idPaciente);
  const [cita, servicios] = await Promise.all([repo.citaEnAtencion(p.idPaciente, idVeterinario), repo.serviciosActivos()]);
  return { paciente: p, cita, servicios };
}

async function registrarConsulta(usuario, idPaciente, datos) {
  const idVeterinario = await veterinarioDe(usuario);
  const p = await paciente(idPaciente);
  const diagnostico = limitar(datos.diagnostico, 'Diagnóstico');
  const tratamiento = limitar(datos.tratamiento, 'Tratamiento');
  if (!diagnostico || !tratamiento) throw u.falla(MSG.CONSULTA_INCOMPLETA);
  const peso = validarPeso(datos.peso);
  const fechaRevision = u.texto(datos.fechaRevision) || null;
  if (fechaRevision && (!u.esFecha(fechaRevision) || fechaRevision < u.hoy())) {
    throw u.falla('La fecha sugerida de revisión no puede ser anterior a hoy.');
  }
  // Consulta no tiene columna Observaciones: se guarda junto con los signos.
  const observaciones = limitar(datos.observaciones, 'Observaciones', 2000);
  const signos = [limitar(datos.signos, 'Signos', 2000), observaciones && `Observaciones: ${observaciones}`]
    .filter(Boolean).join('\n') || null;
  const recomendaciones = limitar(datos.recomendaciones, 'Recomendaciones') || null;
  const alergias = limitar(datos.alergias, 'Alergias') || null;
  // El formulario tiene un solo campo de tratamiento: ese texto queda como tratamiento vigente del expediente.
  const tratamientosVigentes = datos.tratamientosVigentes === undefined
    ? tratamiento
    : (limitar(datos.tratamientosVigentes, 'Tratamientos vigentes') || null);
  const idsServicios = [...new Set([].concat(datos.servicios || []).map(u.entero))];
  const urgencia = datos.urgencia === '1';
  const idCita = u.entero(datos.idCita);
  if (!idCita && !urgencia) throw u.falla("Solo puede registrar la consulta de una cita 'En atención' o marcarla como urgencia sin cita.", 409);

  return ejecutar(async (cx) => {
    const activos = new Set((await repo.serviciosActivos(cx)).map((s) => s.idServicio));
    if (idsServicios.some((id) => !activos.has(id))) throw u.falla('Seleccione únicamente servicios activos del catálogo.');
    if (idCita) {
      const cita = await repo.citaPorId(idCita, cx);
      if (!cita || cita.idVeterinario !== idVeterinario || cita.idPaciente !== p.idPaciente) {
        throw u.falla('La cita no corresponde a este paciente o no está asignada a usted.', 403);
      }
      // Primero la cita: si dos envios llegan a la vez, solo uno logra el cambio.
      if (!await estadosCita.finalizar({ idCita, idVeterinario }, cx)) {
        throw u.falla("La cita ya no está 'En atención'. Revise el historial antes de volver a guardar.", 409);
      }
    }
    const idConsulta = await repo.insertarConsulta({
      idCita, idExpediente: p.idExpediente, idVeterinario, fechaHora: u.ahora(), peso, signos,
      diagnostico, tratamiento, recomendaciones, fechaRevision,
    }, cx);
    for (const idServicio of idsServicios) await repo.insertarServicioRealizado(idConsulta, idServicio, cx);
    if (alergias !== (p.Alergias || null) || tratamientosVigentes !== (p.TratamientosVigentes || null)) {
      await repo.actualizarExpediente({ idExpediente: p.idExpediente, alergias, tratamientos: tratamientosVigentes }, cx);
    }
    await bitacora.registrar({
      idUsuario: usuario.idUsuario, tipoEvento: 'Registro de Consulta', entidadAfectada: 'Consulta',
      descripcion: `Consulta idConsulta=${idConsulta} registrada (${idCita ? `cita idCita=${idCita} finalizada` : 'urgencia sin cita'}), servicios: ${idsServicios.length}`,
    }, cx);
    return { idConsulta, mensaje: idCita ? MSG.CONSULTA_OK : MSG.CONSULTA_URGENCIA_OK };
  });
}

// ---------- UI-21 Correccion de nota ----------
async function notaPropia(idConsulta, idVeterinario, cx, bloquear) {
  const id = u.entero(idConsulta);
  const c = id && await repo.consultaPorId(id, !!bloquear, cx);
  if (!c) throw u.falla('Consulta no encontrada.', 404);
  if (c.idVeterinario !== idVeterinario) throw u.falla('Solo puede corregir sus propias notas.', 403);
  return c;
}

async function prepararCorreccion(usuario, idConsulta) {
  const idVeterinario = await veterinarioDe(usuario);
  const consulta = await notaPropia(idConsulta, idVeterinario);
  const [p, filas] = await Promise.all([paciente(consulta.idPaciente), repo.enmiendasDeConsulta(consulta.idConsulta)]);
  const horas = u.horasDesde(consulta.FechaHora);
  const valores = Object.fromEntries(Object.keys(CAMPOS).map((c) => [c, valorVigente(consulta, filas, c)]));
  return {
    paciente: p, consulta, valores, horas, directa: horas <= HORAS_CORRECCION_DIRECTA,
    enmiendas: filas.map((e) => ({ ...e, ...desempaquetar(e.Justificacion) })),
  };
}

function validarNuevoValor(campo, valor) {
  const nuevo = limitar(valor, 'Nuevo valor o aclaración');
  if (!nuevo) throw u.falla('Escriba el nuevo valor o la aclaración.');
  if (campo === 'Peso') return String(validarPeso(nuevo));
  if (campo === 'Fecha sugerida de revisión') {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(nuevo);
    const iso = m ? `${m[3]}-${m[2]}-${m[1]}` : '';
    if (!u.esFecha(iso)) throw u.falla('Escriba la fecha en formato DD/MM/AAAA.');
    return iso;
  }
  return nuevo;
}

async function corregirNota(usuario, idConsulta, datos) {
  const idVeterinario = await veterinarioDe(usuario);
  const campo = u.texto(datos.campo);
  if (!Object.prototype.hasOwnProperty.call(CAMPOS, campo)) throw u.falla('Seleccione el dato que va a corregir.');
  const motivo = limitar(datos.motivo, 'Motivo', 1000);
  if (!motivo) throw u.falla(MSG.SIN_MOTIVO);
  const nuevoValor = validarNuevoValor(campo, datos.nuevoValor);

  return ejecutar(async (cx) => {
    const consulta = await notaPropia(idConsulta, idVeterinario, cx, true);
    const previas = await repo.enmiendasDeConsulta(consulta.idConsulta, cx);
    if (previas.some((e) => e.CampoCorregido === campo && e.Estado === ESTADO.PENDIENTE)) {
      throw u.falla('Ya hay una solicitud pendiente para ese dato.', 409);
    }
    // El plazo lo decide el servidor en el momento de guardar, no la pantalla.
    const directa = u.horasDesde(consulta.FechaHora) <= HORAS_CORRECCION_DIRECTA;
    const idEnmienda = await repo.insertarEnmienda({
      idConsulta: consulta.idConsulta, idVeterinario, fechaHora: u.ahora(), campo,
      datoOriginal: valorVigente(consulta, previas, campo),
      justificacion: empaquetar({ motivo, nuevoValor }),
      estado: directa ? ESTADO.DIRECTA : ESTADO.PENDIENTE,
    }, cx);
    await bitacora.registrar({
      idUsuario: usuario.idUsuario,
      tipoEvento: directa ? 'Corrección Clínica' : 'Solicitud de Corrección',
      entidadAfectada: 'Consulta',
      descripcion: `${directa ? 'Nota aclaratoria' : 'Solicitud de corrección'} idEnmienda=${idEnmienda} sobre consulta idConsulta=${consulta.idConsulta}`,
    }, cx);
    return { idPaciente: consulta.idPaciente, directa, mensaje: directa ? MSG.ENMIENDA_DIRECTA : MSG.ENMIENDA_SOLICITUD };
  });
}

// ---------- UI-22 Vacunacion ----------
async function vacunacion(idPaciente) {
  const p = await paciente(idPaciente);
  const [catalogo, registros] = await Promise.all([repo.catalogoVacunas(), repo.cartilla(p.idPaciente)]);
  return { paciente: p, catalogo, cartilla: registros, alertas: resumenVacunas(registros), hoy: u.hoy() };
}

async function registrarVacuna(usuario, idPaciente, datos) {
  const idVeterinario = await veterinarioDe(usuario); // el responsable sale de la sesion
  const p = await paciente(idPaciente);
  const idVacuna = u.entero(datos.idVacuna);
  const fechaAplicacion = u.texto(datos.fechaAplicacion);
  if (!idVacuna || !fechaAplicacion) throw u.falla(MSG.VACUNA_INCOMPLETA);
  if (!u.esFecha(fechaAplicacion) || fechaAplicacion > u.hoy()) throw u.falla('La fecha de aplicación no puede ser posterior a hoy.');
  const dosis = limitar(datos.dosis, 'Dosis aplicada', 30);
  if (!dosis) throw u.falla('Escriba la dosis aplicada.');
  const proxima = u.texto(datos.proxima) || null;
  if (proxima && (!u.esFecha(proxima) || proxima <= fechaAplicacion)) {
    throw u.falla('El próximo refuerzo debe ser posterior a la fecha de aplicación.');
  }
  try {
    await ejecutar(async (cx) => {
      if (!(await repo.catalogoVacunas(cx)).some((v) => v.idVacuna === idVacuna)) throw u.falla('La vacuna no está en el catálogo.');
      await repo.insertarVacunacion({ idPaciente: p.idPaciente, idVacuna, fechaAplicacion, idVeterinario, dosis, proxima }, cx);
      await bitacora.registrar({
        idUsuario: usuario.idUsuario, tipoEvento: 'Registro de Vacunación', entidadAfectada: 'Cartilla_de_Vacunacion',
        descripcion: `Vacunación registrada idPaciente=${p.idPaciente} idVacuna=${idVacuna} fecha=${fechaAplicacion}`,
      }, cx);
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw u.falla('Esa vacuna ya está registrada para el paciente en esa fecha.', 409);
    throw err;
  }
  return { mensaje: MSG.VACUNA_OK };
}

// ---------- UI-25 Revision del director ----------
async function solicitudes(idSeleccionada) {
  const lista = (await repo.solicitudesPendientes()).map((e) => ({
    ...e, ...desempaquetar(e.Justificacion), dias: Math.floor(u.horasDesde(e.FechaHora) / 24),
  }));
  const id = u.entero(idSeleccionada);
  return { solicitudes: lista, seleccionada: lista.find((e) => e.idEnmienda === id) || lista[0] || null };
}

async function dictaminar(usuario, idEnmienda, { decision, observacion }) {
  const id = u.entero(idEnmienda);
  if (!id || !['aprobar', 'rechazar'].includes(decision)) throw u.falla('Decisión no válida.');
  const aprobada = decision === 'aprobar';
  const obs = limitar(observacion, 'Observación', 1000);
  if (!aprobada && !obs) throw u.falla('Para rechazar la solicitud escriba una observación.');
  await ejecutar(async (cx) => {
    const e = await repo.enmiendaPorId(id, cx);
    if (!e || e.Estado !== ESTADO.PENDIENTE) throw u.falla('La solicitud ya no está pendiente.', 409);
    const ok = await repo.dictaminar({
      idEnmienda: id, estado: aprobada ? ESTADO.APROBADA : ESTADO.RECHAZADA, idUsuario: usuario.idUsuario,
      fechaHora: u.ahora(), justificacion: empaquetar({ ...desempaquetar(e.Justificacion), observacion: obs }),
    }, cx);
    if (!ok) throw u.falla('La solicitud ya no está pendiente.', 409);
    await bitacora.registrar({
      idUsuario: usuario.idUsuario, tipoEvento: aprobada ? 'Corrección Aprobada' : 'Corrección Rechazada',
      entidadAfectada: 'Consulta',
      descripcion: `Solicitud idEnmienda=${id} de consulta idConsulta=${e.idConsulta} ${aprobada ? 'aprobada' : 'rechazada'}`,
    }, cx);
  });
  return { mensaje: aprobada ? MSG.APROBADA : MSG.RECHAZADA };
}

const pacientes = (texto) => repo.buscarPacientes(u.texto(texto).slice(0, 100));

module.exports = {
  agenda, iniciarAtencion, pacientes, resumen, historial, prepararConsulta, registrarConsulta,
  prepararCorreccion, corregirNota, vacunacion, registrarVacuna, solicitudes, dictaminar, resumenVacunas,
};
