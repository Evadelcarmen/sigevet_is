'use strict';

const express = require('express');
const { ROLES, PANEL_POR_ROL } = require('../../config/roles');
const { renderizar } = require('../middleware/vistas');

const router = express.Router();

// Obtener las cifras del panel de la Dirección.
async function cifrasDirector() {
  const vacio = { correccionesPendientes: 0, citasSemana: 0, consultasMes: 0, inasistenciasMes: 0 };
  try {
    const { pool } = require('../../datos/conexion');
    const [[enm], [sem], [cons], [inas]] = await Promise.all([
      pool.query("SELECT COUNT(*) AS total FROM Enmienda_Clinica WHERE Estado = 'Pendiente'"),
      pool.query("SELECT COUNT(*) AS total FROM Cita WHERE YEARWEEK(Fecha, 1) = YEARWEEK(CURDATE(), 1)"),
      pool.query("SELECT COUNT(*) AS total FROM Consulta WHERE YEAR(FechaHora) = YEAR(CURDATE()) AND MONTH(FechaHora) = MONTH(CURDATE())"),
      pool.query("SELECT COUNT(*) AS total FROM Cita WHERE Estado IN ('No asistió', 'Inasistencia') AND YEAR(Fecha) = YEAR(CURDATE()) AND MONTH(Fecha) = MONTH(CURDATE())"),
    ]);

    return {
      correccionesPendientes: Number(enm[0]?.total || 0),
      citasSemana: Number(sem[0]?.total || 0),
      consultasMes: Number(cons[0]?.total || 0),
      inasistenciasMes: Number(inas[0]?.total || 0),
    };
  } catch (_) {
    return vacio;
  }
}

// Obtener las cifras del panel del médico.
async function cifrasMedico(usuario) {
  try {
    const { agenda } = require('../../logica/clinica/clinicaServicio');
    const { citas, enEspera } = await agenda(usuario);

    return {
      citasHoy: citas.length,
      enEspera: enEspera.length,
      enCurso: citas.filter((c) => c.Estado === 'En atención').length,
    };
  } catch (_) {
    return {
      citasHoy: 0,
      enEspera: 0,
      enCurso: 0,
    };
  }
}

// Cifras y proximas citas del panel de recepcion (citas de hoy, solicitudes, espera y revisiones).
const DESFASE_MX_MS = 6 * 60 * 60 * 1000;
async function cifrasRecepcion(usuario) {
  const vacio = { citasHoy: 0, solicitudes: 0, enEspera: 0, revisiones: 0, proximas: [] };
  try {
    const citasRepo = require('../../datos/repositorios/citasRepositorio');
    const citasServicio = require('../../logica/citas/citasServicio');
    const hoy = new Date(Date.now() - DESFASE_MX_MS).toISOString().slice(0, 10);
    const [delDia, solicitadas, revisiones] = await Promise.all([
      citasRepo.listar({ fecha: hoy }),
      citasRepo.listar({ estado: citasRepo.ESTADO.SOLICITADA }),
      citasServicio.listarRevisiones(usuario),
    ]);
    const activas = [citasRepo.ESTADO.SOLICITADA, citasRepo.ESTADO.CONFIRMADA, citasRepo.ESTADO.EN_ESPERA];
    return {
      citasHoy: delDia.length,
      solicitudes: solicitadas.length,
      enEspera: delDia.filter((c) => c.Estado === citasRepo.ESTADO.EN_ESPERA).length,
      revisiones: revisiones.length,
      proximas: delDia.filter((c) => activas.includes(c.Estado)).slice(0, 5),
    };
  } catch (_) {
    return vacio;
  }
}

// Convertir una fecha a formato YYYY-MM-DD.
function fechaISO(fecha) {
  if (!fecha) return '';

  if (fecha instanceof Date) {
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');

    return `${anio}-${mes}-${dia}`;
  }

  return String(fecha).slice(0, 10);
}

// Convertir una hora a formato HH:mm.
function horaTexto(hora) {
  if (!hora) return '';

  return String(hora).slice(0, 5);
}

// Preparar los datos de las citas para la vista.
function prepararCitas(citas) {
  return citas.map((c) => ({
    ...c,
    fechaISO: fechaISO(c.fecha),
    horaTexto: horaTexto(c.hora),
  }));
}

// Obtener la próxima cita pendiente o confirmada.
function obtenerProximaCita(citas) {
  const ahora = new Date();

  const futuras = citas
    .filter((c) => {
      if (!['Solicitada', 'Confirmada'].includes(c.estado)) {
        return false;
      }

      const fechaHora = new Date(`${c.fechaISO}T${c.horaTexto}:00`);

      return !Number.isNaN(fechaHora.getTime()) && fechaHora >= ahora;
    })
    .sort((a, b) => {
      const fechaA = `${a.fechaISO}T${a.horaTexto}`;
      const fechaB = `${b.fechaISO}T${b.horaTexto}`;

      return fechaA.localeCompare(fechaB);
    });

  return futuras[0] || null;
}

router.get('/', async (req, res, next) => {
  const usuario = req.session.usuario;

  const datos = {
    usuario,
  };

  try {
    if (usuario.rol === ROLES.DIRECTOR) {
      datos.cifras = await cifrasDirector();
    }

    if (usuario.rol === ROLES.MEDICO) {
      datos.cifras = await cifrasMedico(usuario);
    }

    if (usuario.rol === ROLES.RECEPCIONISTA) {
      datos.cifras = await cifrasRecepcion(usuario);
    }

    if (usuario.rol === ROLES.ASISTENTE) {
      const citasRepo = require('../../datos/repositorios/citasRepositorio');
      const adminRepo = require('../../datos/repositorios/administracionRepositorio');
      const fechaPedida = String(req.query.fecha || '');
      const fecha = /^\d{4}-\d{2}-\d{2}$/.test(fechaPedida)
        ? fechaPedida
        : new Date(Date.now() - DESFASE_MX_MS).toISOString().slice(0, 10);
      const idServicio = /^\d+$/.test(String(req.query.idServicio || '')) ? Number(req.query.idServicio) : '';

      const [delDia, servicios] = await Promise.all([
        citasRepo.listar({ fecha }),
        adminRepo.listarServicios(),
      ]);

      datos.fecha = fecha;
      datos.idServicio = idServicio;
      datos.servicios = servicios.filter((sv) => sv.Activo !== 0 && sv.Activo !== false);
      datos.citas = delDia.filter((c) => !idServicio || c.idServicio === idServicio);
    }

    if (usuario.rol === ROLES.PROPIETARIO) {
      const {
        obtenerMisCitas,
        obtenerDatosSolicitud,
      } = require('../../logica/citas/citasPropietarioServicio');

      const [citasOriginales, datosSolicitud] = await Promise.all([
        obtenerMisCitas(usuario),
        obtenerDatosSolicitud(usuario),
      ]);

      datos.citas = prepararCitas(citasOriginales);
      datos.mascotas = datosSolicitud.mascotas;
      datos.proximaCita = obtenerProximaCita(datos.citas);
    }

    renderizar(
      res,
      next,
      `panel/${PANEL_POR_ROL[usuario.rol]}`,
      datos
    );
  } catch (error) {
    next(error);
  }
});

module.exports = router;