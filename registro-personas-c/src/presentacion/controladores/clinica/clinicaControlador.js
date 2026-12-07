'use strict';
const servicio = require('../../../logica/clinica/clinicaServicio');
const MSG = require('../../../logica/clinica/mensajes');
const util = require('../../../logica/clinica/util');
const { CAMPOS } = require('../../../logica/clinica/enmiendas');
const { renderizar, mostrarError } = require('../../middleware/vistas');
const { ROLES } = require('../../../config/roles');

const quien = (req) => req.session.usuario;
const avisar = (req, mensaje) => { req.session.avisoClinica = mensaje; };

function pintar(req, res, next, vista, datos, status = 200) {
  const aviso = req.session.avisoClinica || null;
  delete req.session.avisoClinica;
  renderizar(res, next, `clinica/${vista}`, { error: null, datos: {}, aviso, MSG, f: util, CAMPOS, ROLES, ...datos }, status);
}

function fallo(res, next, err) {
  if (!err.esDeNegocio) return next(err);
  return mostrarError(res, next, err.status, err.status === 403 ? 'Acceso denegado' : 'No se pudo continuar', err.message);
}

const manejar = (fn) => async (req, res, next) => {
  try { await fn(req, res, next); } catch (err) { fallo(res, next, err); }
};

// Si un formulario tiene un error, se vuelve a mostrar sin perder lo capturado.
const conFormulario = (vista, cargar, accion) => async (req, res, next) => {
  try {
    await accion(req, res);
  } catch (err) {
    if (!err.esDeNegocio || ![400, 409].includes(err.status)) return fallo(res, next, err);
    try {
      pintar(req, res, next, vista, { ...(await cargar(req)), error: err.message, datos: req.body }, err.status);
    } catch (e) { fallo(res, next, e); }
  }
  return undefined;
};

const cargarConsulta = (req) => servicio.prepararConsulta(quien(req), req.params.idPaciente);
const cargarCorreccion = (req) => servicio.prepararCorreccion(quien(req), req.params.idConsulta);
const cargarVacunacion = (req) => servicio.vacunacion(req.params.idPaciente);
const cargarRevision = (req) => servicio.solicitudes(req.params.idEnmienda || req.query.id);

const DESTINOS = Object.freeze({
  resumen: 'Resumen de antecedentes', historial: 'Historial clínico',
  consulta: 'Registro de consulta', vacunacion: 'Vacunación y cartilla',
});

module.exports = {
  agenda: manejar(async (req, res, next) => pintar(req, res, next, 'agenda', await servicio.agenda(quien(req), req.query.fecha))),

  agendaDatos: manejar(async (req, res) => {
    const { enEspera, citas } = await servicio.agenda(quien(req), req.query.fecha);
    res.set('Cache-Control', 'no-store').json({
      enEspera: enEspera.map((c) => c.idCita),
      firma: citas.map((c) => `${c.idCita}:${c.Estado}:${c.Hora}`).join('|'),
    });
  }),

  iniciar: manejar(async (req, res) => {
    const cita = await servicio.iniciarAtencion(quien(req), req.params.idCita);
    res.redirect(`/clinica/pacientes/${cita.idPaciente}/resumen`);
  }),

  pacientes: manejar(async (req, res, next) => {
    const destino = Object.prototype.hasOwnProperty.call(DESTINOS, req.query.destino) ? req.query.destino : 'historial';
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    pintar(req, res, next, 'pacientes', { destino, titulo: DESTINOS[destino], q, pacientes: await servicio.pacientes(q) });
  }),

  resumen: manejar(async (req, res, next) => pintar(req, res, next, 'resumen', await servicio.resumen(req.params.idPaciente))),

  historial: manejar(async (req, res, next) => pintar(req, res, next, 'historial',
    await servicio.historial(quien(req), req.params.idPaciente, req.query))),

  formularioConsulta: manejar(async (req, res, next) => pintar(req, res, next, 'consulta', await cargarConsulta(req))),
  guardarConsulta: conFormulario('consulta', cargarConsulta, async (req, res) => {
    const r = await servicio.registrarConsulta(quien(req), req.params.idPaciente, req.body);
    avisar(req, r.mensaje);
    res.redirect(`/clinica/expedientes/${Number(req.params.idPaciente)}`);
  }),

  formularioCorreccion: manejar(async (req, res, next) => pintar(req, res, next, 'correccion', await cargarCorreccion(req))),
  guardarCorreccion: conFormulario('correccion', cargarCorreccion, async (req, res) => {
    const r = await servicio.corregirNota(quien(req), req.params.idConsulta, req.body);
    avisar(req, r.mensaje);
    res.redirect(`/clinica/expedientes/${r.idPaciente}`);
  }),

  vacunacion: manejar(async (req, res, next) => pintar(req, res, next, 'vacunacion', await cargarVacunacion(req))),
  guardarVacuna: conFormulario('vacunacion', cargarVacunacion, async (req, res) => {
    const r = await servicio.registrarVacuna(quien(req), req.params.idPaciente, req.body);
    avisar(req, r.mensaje);
    res.redirect(`/clinica/pacientes/${Number(req.params.idPaciente)}/vacunacion`);
  }),

  revision: manejar(async (req, res, next) => pintar(req, res, next, 'revision', await cargarRevision(req))),
  dictaminar: conFormulario('revision', cargarRevision, async (req, res) => {
    const r = await servicio.dictaminar(quien(req), req.params.idEnmienda, req.body);
    avisar(req, r.mensaje);
    res.redirect('/clinica/correcciones');
  }),
};
