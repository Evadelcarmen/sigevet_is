'use strict';
const repo = require('../../datos/repositorios/reporteRepositorio');

const MAX_DIAS = 366; // RNF-06: reportes de hasta 12 meses

function errorDeEntrada(mensaje) {
  const e = new Error(mensaje);
  e.status = 400;
  return e;
}

// Valida el rango que llega en la URL antes de tocar la base.
function validarRango(desde, hasta) {
  const formato = /^\d{4}-\d{2}-\d{2}$/;
  if (!formato.test(desde) || !formato.test(hasta) || Number.isNaN(Date.parse(desde)) || Number.isNaN(Date.parse(hasta))) {
    throw errorDeEntrada('Las fechas deben tener el formato AAAA-MM-DD.');
  }
  if (desde > hasta) throw errorDeEntrada('La fecha inicial no puede ser posterior a la final.');
  if ((Date.parse(hasta) - Date.parse(desde)) / 86400000 > MAX_DIAS) {
    throw errorDeEntrada('El rango no puede superar 12 meses.');
  }
}

// UI-24: consultas atendidas, servicios mas solicitados, citas por estado (incluye canceladas y no presentadas)
// y carga de trabajo por veterinario.
async function generarReporte(desde, hasta) {
  validarRango(desde, hasta);
  const [citasPorEstado, consultas, servicios, carga] = await Promise.all([
    repo.citasPorEstado(desde, hasta),
    repo.consultasAtendidas(desde, hasta),
    repo.serviciosRealizados(desde, hasta),
    repo.cargaPorVeterinario(desde, hasta),
  ]);
  return { desde, hasta, citasPorEstado, consultasAtendidas: consultas, serviciosRealizados: servicios, cargaPorVeterinario: carga };
}

module.exports = { validarRango, generarReporte };
