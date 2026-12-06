'use strict';
// Fechas con la hora oficial del servidor en America/Mexico_City (RNF-23) y errores del modulo.
const formato = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Mexico_City', hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

function ahora(instante = new Date()) {
  const p = Object.fromEntries(formato.formatToParts(instante).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}
const hoy = () => ahora().slice(0, 10);

// Horas entre dos textos 'AAAA-MM-DD HH:MM:SS' expresados en la misma zona.
const aMs = (t) => Date.parse(`${String(t).replace(' ', 'T')}Z`);
const horasDesde = (t) => (aMs(ahora()) - aMs(t)) / 3600000;

function sumarDias(fecha, dias) {
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * 86400000).toISOString().slice(0, 10);
}

function esFecha(t) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(t))) return false;
  const ms = Date.parse(`${t}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === t;
}

const fechaLocal = (f) => (f ? String(f).slice(0, 10).split('-').reverse().join('/') : '');
const horaLocal = (h) => (h ? String(h).slice(0, 5) : '');
const fechaHoraLocal = (t) => (t ? `${fechaLocal(t)} ${String(t).slice(11, 16)}` : '');

function falla(mensaje, status = 400) {
  const e = new Error(mensaje);
  e.status = status;
  e.esDeNegocio = true;
  return e;
}

const texto = (v) => (typeof v === 'string' ? v.trim() : '');

function entero(v) {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

module.exports = { ahora, hoy, horasDesde, sumarDias, esFecha, fechaLocal, horaLocal, fechaHoraLocal, falla, texto, entero };
