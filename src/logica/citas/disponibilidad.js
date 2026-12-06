'use strict';
// Calculo de horarios disponibles de un veterinario (UI-10, UI-11, UI-12, UI-13 y UI-14).
// No usa SQL ni conexion: recibe los turnos y las citas ya consultadas y decide los huecos.

// Cada cuantos minutos puede empezar una cita dentro de un turno.
const MINUTOS_PASO = 15;
// Mexico no usa horario de verano desde 2022: la Ciudad de Mexico es UTC-6 todo el ano.
const DESFASE_MX_MS = 6 * 60 * 60 * 1000;

const MENSAJES = Object.freeze({
  SIN_TURNO: 'El médico veterinario no tiene turno disponible en el horario indicado.',
  NO_DISPONIBLE: 'El horario seleccionado no está disponible o se traslapa con otra cita.',
});

// 0 = domingo ... 6 = sabado (igual que Date.getUTCDay)
const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

// Convierte lo que haya escrito el administrador ("Lunes", "LUNES", "miércoles", "Mié", "sab.")
// en el numero de dia. Devuelve -1 si no lo reconoce. Acepta abreviaturas de 3 letras o mas.
function indiceDia(texto) {
  const limpio = String(texto ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z]/g, '');
  if (limpio.length < 3) return -1;
  return DIAS.findIndex((dia) => dia.startsWith(limpio));
}

// Dia de la semana de una fecha 'AAAA-MM-DD' (sin depender de la zona horaria del servidor).
function diaDeSemana(fecha) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fecha))) return -1;
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay();
}

function aMinutos(hora) {
  const [h, m] = String(hora).split(':');
  return Number(h) * 60 + Number(m);
}

function aTexto(minutos) {
  const h = String(Math.floor(minutos / 60)).padStart(2, '0');
  const m = String(minutos % 60).padStart(2, '0');
  return `${h}:${m}`;
}

// Fecha y hora actuales en Ciudad de Mexico, a partir de la hora del servidor.
function ahoraEnMexico(ahora) {
  const mx = new Date(ahora.getTime() - DESFASE_MX_MS);
  return { hoy: mx.toISOString().slice(0, 10), minutos: mx.getUTCHours() * 60 + mx.getUTCMinutes() };
}

// La BD puede devolver el booleano como true, 1 o '1'.
function esAusente(valor) {
  return valor === true || valor === 1 || valor === '1';
}

// Turnos que aplican ese dia y en los que el veterinario no esta ausente.
// Un descanso se representa con dos turnos el mismo dia (por ejemplo 09-13 y 15-18).
function turnosVigentes(turnos, fecha) {
  const dia = diaDeSemana(fecha);
  return (turnos || [])
    .filter((t) => indiceDia(t.DiaSemana) === dia && !esAusente(t.EstadoAusencia))
    .map((t) => ({ inicio: aMinutos(t.HoraInicio), fin: aMinutos(t.HoraFin) }));
}

function aIntervalos(citasOcupadas) {
  return (citasOcupadas || []).map((c) => {
    const inicio = aMinutos(c.Hora);
    return { inicio, fin: inicio + Number(c.duracion) };
  });
}

const seTraslapa = (inicio, fin, ocupados) => ocupados.some((o) => inicio < o.fin && o.inicio < fin);

// Horas de inicio ('HH:MM') en las que cabe una cita de `duracion` minutos.
// turnos: filas de Turno_del_Veterinario. citasOcupadas: [{ Hora, duracion }] de ese dia.
// ahora: hora del servidor; si la fecha es hoy, solo se ofrecen horas posteriores a la actual.
function calcularHuecos({ turnos, citasOcupadas = [], fecha, duracion, ahora = new Date(), paso = MINUTOS_PASO }) {
  if (!(Number(duracion) > 0)) return [];
  const { hoy, minutos } = ahoraEnMexico(ahora);
  if (fecha < hoy) return [];

  const ocupados = aIntervalos(citasOcupadas);
  const huecos = new Set();
  turnosVigentes(turnos, fecha).forEach((turno) => {
    for (let inicio = turno.inicio; inicio + duracion <= turno.fin; inicio += paso) {
      if (fecha === hoy && inicio <= minutos) continue;
      if (!seTraslapa(inicio, inicio + duracion, ocupados)) huecos.add(inicio);
    }
  });
  return [...huecos].sort((a, b) => a - b).map(aTexto);
}

// Revisa una hora concreta: dentro de un turno vigente, en el futuro y sin traslape.
function validarHorario({ turnos, citasOcupadas = [], fecha, hora, duracion, ahora = new Date() }) {
  const inicio = aMinutos(hora);
  const fin = inicio + Number(duracion);

  const cabeEnTurno = turnosVigentes(turnos, fecha).some((t) => t.inicio <= inicio && fin <= t.fin);
  if (!cabeEnTurno) return { ok: false, mensaje: MENSAJES.SIN_TURNO };

  const { hoy, minutos } = ahoraEnMexico(ahora);
  const yaPaso = fecha < hoy || (fecha === hoy && inicio <= minutos);
  if (yaPaso || seTraslapa(inicio, fin, aIntervalos(citasOcupadas))) {
    return { ok: false, mensaje: MENSAJES.NO_DISPONIBLE };
  }
  return { ok: true };
}

module.exports = {
  MINUTOS_PASO,
  MENSAJES,
  indiceDia,
  diaDeSemana,
  calcularHuecos,
  validarHorario,
};
