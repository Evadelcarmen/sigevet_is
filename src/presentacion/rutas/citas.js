'use strict';
// Rutas del modulo de citas (D). El montaje con requerirSesion y requerirRol va en rutas/index.js;
// aqui cada ruta repite su requerirRol. Las rutas fijas van ANTES de /:idCita para que
// "agenda", "solicitudes", etc. no se tomen como un id.
const express = require('express');
const { body, validationResult } = require('express-validator');
const { requerirRol, requerirDuenoCita } = require('../middleware');
const { ROLES } = require('../../config/roles');
const citasServicio = require('../../logica/citas/citasServicio');
const disponibilidadSrv = require('../../logica/citas/disponibilidadServicio');
const transiciones = require('../../logica/estados/transiciones');
const citasRepo = require('../../datos/repositorios/citasRepositorio');
const adminRepo = require('../../datos/repositorios/administracionRepositorio');

const router = express.Router();

const DESFASE_MX_MS = 6 * 60 * 60 * 1000;
const hoyMx = () => new Date(Date.now() - DESFASE_MX_MS).toISOString().slice(0, 10);
const DESTINOS_VALIDOS = ['/citas/agenda', '/citas/solicitudes', '/citas/mis-citas'];

// Datos comunes de toda vista de citas (csrfToken lo pone el middleware csrf en res.locals).
function base(req, res, extra = {}) {
  return {
    usuario: req.session.usuario,
    csrfToken: res.locals.csrfToken || '',
    aviso: req.query.aviso || null,
    error: req.query.error || null,
    ...extra,
  };
}

const aviso = (texto) => `aviso=${encodeURIComponent(texto)}`;

function conParametro(url, clave, valor) {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}${clave}=${encodeURIComponent(valor)}`;
}

// Errores esperados del servicio (400-409) vuelven a la pantalla con el mensaje; el resto va a next.
function manejar(err, res, next, destino) {
  if (err && err.status && err.status < 500) {
    return res.redirect(conParametro(destino, 'error', err.message));
  }
  return next(err);
}

// Si la validacion falla, vuelve a la pantalla con el mensaje (las listas del formulario se recargan).
const validarYVolver = (destino) => (req, res, next) => {
  const errores = validationResult(req);
  if (errores.isEmpty()) return next();
  const url = typeof destino === 'function' ? destino(req) : destino;
  return res.redirect(conParametro(url, 'error', errores.array().map((e) => e.msg).join(' ')));
};

// Veterinarios y servicios para los formularios (repositorio de B).
async function opcionesFormulario() {
  const [veterinarios, servicios] = await Promise.all([
    adminRepo.listarVeterinarios(),
    adminRepo.listarServicios(),
  ]);
    return { veterinarios, servicios: servicios.filter((s) => s.Activo !== 0 && s.Activo !== false) };
}

// ---------------------------------------------------------------- Pantallas fijas
// UI-09. Agenda (Recepcionista, Medico, Director). El medico solo ve la suya.
router.get('/agenda', requerirRol(ROLES.RECEPCIONISTA, ROLES.MEDICO, ROLES.DIRECTOR), async (req, res, next) => {
  try {
    const usuario = req.session.usuario;
    const filtros = { fecha: req.query.fecha || hoyMx() };
    if (req.query.idVeterinario) filtros.idVeterinario = Number(req.query.idVeterinario);
    if (usuario.rol === ROLES.MEDICO) {
      const ident = await citasRepo.identidadDeUsuario(usuario.idUsuario);
      filtros.idVeterinario = ident && ident.idVeterinario;
    }
    const [citas, veterinarios] = await Promise.all([citasRepo.listar(filtros), adminRepo.listarVeterinarios()]);
    res.render('citas/agenda', base(req, res, {
      citas, veterinarios, fecha: filtros.fecha, idVeterinario: filtros.idVeterinario || '',
      estadosSiguientes: (estado) => transiciones.estadosSiguientes(estado, usuario.rol),
    }));
  } catch (err) { next(err); }
});

// UI-10. Registrar cita (recepcion) y solicitar cita (propietario) comparten vista.
async function formularioNueva(req, res, next) {
  try {
    const opciones = await opcionesFormulario();
    let pacientes = [];
    if (req.session.usuario.rol === ROLES.PROPIETARIO) {
      const ident = await citasRepo.identidadDeUsuario(req.session.usuario.idUsuario);
      if (ident && ident.idPropietario != null) {
        pacientes = await citasRepo.listarPacientesDePropietario(ident.idPropietario);
      }
    }
    // Recepcionista: la vista busca mascotas con /citas/pacientes?q=
    res.render('citas/nueva', base(req, res, { ...opciones, pacientes, datos: {}, errores: [] }));
  } catch (err) { next(err); }
}
router.get('/nueva', requerirRol(ROLES.RECEPCIONISTA), formularioNueva);
router.get('/solicitar', requerirRol(ROLES.PROPIETARIO), formularioNueva);

// Horarios libres para el formulario (JSON). Usa la duracion del servicio elegido.
router.get('/disponibilidad', requerirRol(ROLES.RECEPCIONISTA, ROLES.PROPIETARIO), async (req, res, next) => {
  try {
    const { idVeterinario, fecha, idServicio } = req.query;
    const servicio = await citasRepo.buscarServicio(Number(idServicio));
    if (!servicio || !idVeterinario || !fecha) return res.status(400).json({ ok: false, huecos: [] });
    const huecos = await disponibilidadSrv.disponibilidad(Number(idVeterinario), fecha, servicio.duracion);
    res.json({ ok: true, huecos });
  } catch (err) { next(err); }
});

// Busqueda de mascotas para el formulario de recepcion (JSON).
router.get('/pacientes', requerirRol(ROLES.RECEPCIONISTA), async (req, res, next) => {
  try {
    const pacientes = await citasRepo.buscarPacientesParaCita(req.query.q);
    res.json({ ok: true, pacientes });
  } catch (err) { next(err); }
});

// Mis citas (propietario).
router.get('/mis-citas', requerirRol(ROLES.PROPIETARIO), async (req, res, next) => {
  try {
    const ident = await citasRepo.identidadDeUsuario(req.session.usuario.idUsuario);
    const citas = ident && ident.idPropietario != null
      ? await citasRepo.listar({ idPropietario: ident.idPropietario }) : [];
    res.render('citas/misCitas', base(req, res, { citas }));
  } catch (err) { next(err); }
});

// UI-12. Bandeja de solicitudes.
router.get('/solicitudes', requerirRol(ROLES.RECEPCIONISTA), async (req, res, next) => {
  try {
    const citas = await citasRepo.listar({ estado: citasRepo.ESTADO.SOLICITADA });
    res.render('citas/solicitudes', base(req, res, { citas }));
  } catch (err) { next(err); }
});

// UI-13. Reasignar (varias citas a un veterinario).
router.get('/reasignar', requerirRol(ROLES.RECEPCIONISTA), async (req, res, next) => {
  try {
    const filtros = { fecha: req.query.fecha || hoyMx() };
    if (req.query.idVeterinario) filtros.idVeterinario = Number(req.query.idVeterinario);
    const [citas, veterinarios] = await Promise.all([citasRepo.listar(filtros), adminRepo.listarVeterinarios()]);
    res.render('citas/reasignar', base(req, res, {
      citas, veterinarios, fecha: filtros.fecha, idVeterinario: filtros.idVeterinario || '', errores: [],
    }));
  } catch (err) { next(err); }
});

router.post('/reasignar',
  requerirRol(ROLES.RECEPCIONISTA),
  body('idVeterinario').isInt({ min: 1 }).withMessage('Seleccione un veterinario.'),
  validarYVolver('/citas/reasignar'),
  async (req, res, next) => {
    try {
      const ids = [].concat(req.body.idsCita || []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
      const total = await citasServicio.reasignarVarias(ids, Number(req.body.idVeterinario), req.session.usuario);
      res.redirect(`/citas/reasignar?${aviso(`Se reasignaron ${total} cita(s) correctamente.`)}`);
    } catch (err) { manejar(err, res, next, '/citas/reasignar'); }
  });

// UI-14. Seguimiento de revisiones.
router.get('/revisiones', requerirRol(ROLES.RECEPCIONISTA), async (req, res, next) => {
  try {
    const estado = ['proxima', 'vencida'].includes(req.query.estado) ? req.query.estado : undefined;
    const revisiones = await citasServicio.listarRevisiones(req.session.usuario, undefined, { estado });
    res.render('citas/revisiones', base(req, res, { revisiones, filtro: estado || '' }));
  } catch (err) { next(err); }
});

// ---------------------------------------------------------------- Crear
const volverDeNueva = (req) => (req.session.usuario.rol === ROLES.PROPIETARIO ? '/citas/solicitar' : '/citas/nueva');

// /nueva (recepcion) y /solicitar (propietario) usan el mismo manejador; el servicio decide el estado inicial.
router.post(['/nueva', '/solicitar'],
  requerirRol(ROLES.RECEPCIONISTA, ROLES.PROPIETARIO),
  body('idPaciente').isInt({ min: 1 }).withMessage('Seleccione una mascota.'),
  body('idServicio').isInt({ min: 1 }).withMessage('Seleccione un servicio.'),
  body('idVeterinario').isInt({ min: 1 }).withMessage('Seleccione un veterinario.'),
  body('fecha').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Seleccione una fecha válida.'),
  body('hora').matches(/^([01]\d|2[0-3]):[0-5]\d/).withMessage('Seleccione una hora válida.'),
  body('motivo').optional().isLength({ max: 250 }).withMessage('El motivo es demasiado largo.'),
  validarYVolver(volverDeNueva),
  async (req, res, next) => {
    const usuario = req.session.usuario;
    try {
      const idCita = await citasServicio.solicitarCita({
        idPaciente: Number(req.body.idPaciente),
        idServicio: Number(req.body.idServicio),
        idVeterinario: Number(req.body.idVeterinario),
        fecha: req.body.fecha,
        hora: req.body.hora,
        motivo: req.body.motivo || '',
      }, usuario);
      const destino = usuario.rol === ROLES.PROPIETARIO ? '/citas/mis-citas' : `/citas/${idCita}`;
      res.redirect(`${destino}?${aviso('Cita registrada correctamente.')}`);
    } catch (err) { manejar(err, res, next, volverDeNueva(req)); }
  });

// ---------------------------------------------------------------- Con id de cita
router.get('/:idCita', requerirRol(ROLES.RECEPCIONISTA, ROLES.PROPIETARIO, ROLES.MEDICO, ROLES.DIRECTOR),
  requerirDuenoCita('idCita'), async (req, res, next) => {
    try {
      const cita = await citasRepo.buscarPorId(Number(req.params.idCita));
      if (!cita) return next(Object.assign(new Error('La cita no existe.'), { status: 404 }));
      const opciones = await opcionesFormulario();
      res.render('citas/detalle', base(req, res, {
        cita, ...opciones, errores: [],
        estadosSiguientes: transiciones.estadosSiguientes(cita.Estado, req.session.usuario.rol),
      }));
    } catch (err) { next(err); }
  });

// Cambiar estado: confirmar, rechazar, cancelar, llegada, no presentada.
router.post('/:idCita/estado',
  requerirRol(ROLES.RECEPCIONISTA, ROLES.PROPIETARIO, ROLES.MEDICO),
  requerirDuenoCita('idCita'),
  body('nuevoEstado').notEmpty().withMessage('Indique el nuevo estado.'),
  body('motivo').optional().isLength({ max: 250 }).withMessage('El motivo es demasiado largo.'),
  validarYVolver((req) => `/citas/${Number(req.params.idCita)}`),
  async (req, res, next) => {
    const id = Number(req.params.idCita);
    const volver = DESTINOS_VALIDOS.includes(req.body.volver) ? req.body.volver : `/citas/${id}`;
    try {
      await citasServicio.cambiarEstado(id, req.body.nuevoEstado, req.session.usuario, undefined,
        { motivo: req.body.motivo || '' });
      res.redirect(`${volver}?${aviso('Estado actualizado correctamente.')}`);
    } catch (err) { manejar(err, res, next, volver); }
  });

// Modificar / reprogramar.
router.post('/:idCita/modificar',
  requerirRol(ROLES.RECEPCIONISTA, ROLES.PROPIETARIO),
  requerirDuenoCita('idCita'),
  body('fecha').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Seleccione una fecha válida.'),
  body('hora').matches(/^([01]\d|2[0-3]):[0-5]\d/).withMessage('Seleccione una hora válida.'),
  body('motivo').optional().isLength({ max: 250 }).withMessage('El motivo es demasiado largo.'),
  validarYVolver((req) => `/citas/${Number(req.params.idCita)}`),
  async (req, res, next) => {
    const id = Number(req.params.idCita);
    try {
      await citasServicio.modificar(id, {
        fecha: req.body.fecha,
        hora: req.body.hora,
        idServicio: req.body.idServicio ? Number(req.body.idServicio) : null,
        idVeterinario: req.body.idVeterinario ? Number(req.body.idVeterinario) : null,
        motivo: req.body.motivo || '',
      }, req.session.usuario);
      res.redirect(`/citas/${id}?${aviso('Cita reprogramada correctamente.')}`);
    } catch (err) { manejar(err, res, next, `/citas/${id}`); }
  });

module.exports = router;