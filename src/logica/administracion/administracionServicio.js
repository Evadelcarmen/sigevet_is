'use strict';
// Logica de administracion (UI-23, UI-27 a UI-32): cuentas del personal, turnos y ausencias,
// catalogo de servicios y catalogo de vacunas.
//
// Reglas:
//  - Toda escritura corre dentro de una unidad de trabajo (ejecutar) y deja un evento en la bitacora.
//  - Las cuentas se crean con credenciales.crearCuentaConTemporal (contrasena temporal, cambio obligatorio).
//  - El servicio valida y lanza errores con `status` (400/404/409); el controlador los muestra en la vista.
//  - Los eventos se escriben como texto fijo (TURNO_CREADO, ...) para no depender de bitacoraServicio.EVENTO.
const { ejecutar } = require('../../datos/unidadDeTrabajo');
const repo = require('../../datos/repositorios/administracionRepositorio');
const bitacora = require('../seguridad/bitacoraServicio');
const credenciales = require('../seguridad/credencialesServicio');
const { ROLES } = require('../../config/roles');

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

function falla(mensaje, status = 400) { const e = new Error(mensaje); e.status = status; return e; }
const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());
const opcional = (v) => { const t = texto(v); return t === '' ? null : t; };
const entero = (v) => { const n = Number(v); return Number.isInteger(n) ? n : NaN; };

/** Traduce un error de llave duplicada de MariaDB a un mensaje claro. */
function traducirDuplicado(err, mensaje) {
  if (err && (err.code === 'ER_DUP_ENTRY' || err.errno === 1062)) throw falla(mensaje, 409);
  throw err;
}

async function auditar(actor, tipoEvento, entidadAfectada, descripcion, cx) {
  await bitacora.registrar({ idUsuario: actor.idUsuario, tipoEvento, entidadAfectada, descripcion }, cx);
}

// ---------------------------------------------------------------- Cuentas (UI-28)
async function cuentas() { return repo.listarCuentas(); }

/**
 * Crea una cuenta del personal con contrasena temporal. Si el rol es Medico veterinario,
 * tambien crea su registro en Veterinario (cedula obligatoria) en la MISMA transaccion.
 * Devuelve { idUsuario, contrasenaTemporal }; la contrasena se muestra una sola vez.
 */
async function crearCuenta({ nombrecompleto, correo, nombreRol, cedula, telefono }, actor) {
  if (!texto(nombrecompleto) || !texto(correo)) throw falla('Indique el nombre completo y el correo.');
  if (!Object.values(ROLES).includes(nombreRol) || nombreRol === ROLES.PROPIETARIO) {
    throw falla('Seleccione un rol válido. Las cuentas de propietarios las crea Recepción.');
  }
  if (nombreRol === ROLES.MEDICO && !texto(cedula)) {
    throw falla('La cédula profesional es obligatoria para un médico veterinario.');
  }
  try {
    return await ejecutar(async (cx) => {
      const r = await credenciales.crearCuentaConTemporal({ nombreRol, correo, nombrecompleto: texto(nombrecompleto), actor }, cx);
      if (nombreRol === ROLES.MEDICO) {
        await repo.crearVeterinario({ idUsuario: r.idUsuario, cedula: texto(cedula), telefono: opcional(telefono) }, cx);
      }
      return r;
    });
  } catch (err) {
    return traducirDuplicado(err, 'Ya existe una cuenta con ese correo o una cédula igual.');
  }
}

async function cambiarEstadoCuenta(idUsuario, activa, actor) {
  const id = entero(idUsuario);
  if (!(id > 0)) throw falla('Cuenta no válida.');
  if (!activa && id === actor.idUsuario) throw falla('No puede desactivar su propia cuenta.', 400);
  return ejecutar(async (cx) => {
    const filas = await repo.cambiarEstadoCuenta(id, !!activa, cx);
    if (!filas) throw falla('La cuenta no existe.', 404);
    await auditar(actor, activa ? 'CUENTA_ACTIVADA' : 'CUENTA_DESACTIVADA', 'Usuario',
      `${activa ? 'Activó' : 'Desactivó'} la cuenta idUsuario=${id}`, cx);
    return true;
  });
}

/** Edita nombre, rol y estado de una cuenta del personal. Devuelve { desactivada }. */
async function editarCuenta(idUsuario, { nombrecompleto, nombreRol, Estado }, actor) {
  const id = entero(idUsuario);
  const nombre = texto(nombrecompleto);
  const activa = Estado === '1';
  if (!(id > 0)) throw falla('Cuenta no válida.');
  if (!nombre) throw falla('Indique el nombre completo.');
  if (!Object.values(ROLES).includes(nombreRol) || nombreRol === ROLES.PROPIETARIO) throw falla('Seleccione un rol válido.');
  return ejecutar(async (cx) => {
    const antes = (await repo.listarCuentas(cx)).find((c) => c.idUsuario === id);
    if (!antes) throw falla('La cuenta no existe.', 404);
    if (antes.rol === ROLES.PROPIETARIO) throw falla('Las cuentas de propietarios no se editan aquí.');
    if (id === actor.idUsuario && (!activa || nombreRol !== antes.rol)) {
      throw falla('No puede desactivar su propia cuenta ni cambiar su propio rol.');
    }
    // El médico veterinario tiene además un registro con cédula y turnos: su rol no se cambia desde aquí.
    if (nombreRol !== antes.rol && [nombreRol, antes.rol].includes(ROLES.MEDICO)) {
      throw falla('No se puede cambiar desde o hacia el rol Médico veterinario en esta pantalla.');
    }
    await repo.actualizarCuenta({ idUsuario: id, nombrecompleto: nombre, nombreRol, Estado: activa }, cx);
    await auditar(actor, 'CUENTA_ACTUALIZADA', 'Usuario',
      `Actualizó la cuenta idUsuario=${id} (rol ${nombreRol}, ${activa ? 'activa' : 'inactiva'})`, cx);
    return { desactivada: !!antes.Estado && !activa };
  });
}

// ---------------------------------------------------------------- Turnos y ausencias (UI-29)
/** Devuelve [turnos, veterinarios] para la vista. */
async function turnos() { return Promise.all([repo.listarTurnos(), repo.listarVeterinarios()]); }

function validarTurno(d) {
  const idVeterinario = entero(d.idVeterinario);
  if (!(idVeterinario > 0)) throw falla('Seleccione un veterinario.');
  if (!DIAS.includes(d.DiaSemana)) throw falla('Seleccione un día válido.');
  if (!HORA.test(texto(d.HoraInicio)) || !HORA.test(texto(d.HoraFin))) throw falla('Indique la hora de inicio y de fin (HH:MM).');
  if (texto(d.HoraFin) <= texto(d.HoraInicio)) throw falla('La hora final debe ser posterior a la inicial.');
  return { idVeterinario, DiaSemana: d.DiaSemana, HoraInicio: texto(d.HoraInicio), HoraFin: texto(d.HoraFin) };
}

/** Crea el turno, o lo actualiza si llega idTurno. Devuelve el id del turno. */
async function guardarTurno(d, actor) {
  const t = validarTurno(d);
  const idTurno = d.idTurno ? entero(d.idTurno) : null;
  if (d.idTurno && !(idTurno > 0)) throw falla('Turno no válido.');
  return ejecutar(async (cx) => {
    // Un veterinario no puede tener dos turnos que se traslapen el mismo dia.
    const existentes = await repo.listarTurnos(cx);
    const choque = existentes.some((x) => x.idVeterinario === t.idVeterinario && x.DiaSemana === t.DiaSemana
      && x.idTurno !== idTurno
      && String(x.HoraInicio).slice(0, 5) < t.HoraFin && t.HoraInicio < String(x.HoraFin).slice(0, 5));
    if (choque) throw falla('El veterinario ya tiene un turno que se traslapa ese día.', 409);

    if (idTurno) {
      const filas = await repo.actualizarTurno({ ...t, idTurno }, cx);
      if (!filas) throw falla('El turno no existe.', 404);
      await auditar(actor, 'TURNO_ACTUALIZADO', 'Turno_del_Veterinario',
        `Actualizó el turno idTurno=${idTurno} (${t.DiaSemana} ${t.HoraInicio}-${t.HoraFin}, idVeterinario=${t.idVeterinario})`, cx);
      return idTurno;
    }
    const nuevo = await repo.crearTurno(t, cx);
    await auditar(actor, 'TURNO_CREADO', 'Turno_del_Veterinario',
      `Creó el turno idTurno=${nuevo} (${t.DiaSemana} ${t.HoraInicio}-${t.HoraFin}, idVeterinario=${t.idVeterinario})`, cx);
    return nuevo;
  });
}

/** Marca (true) o retira (false) la ausencia de un turno. */
async function ausencia(idTurno, ausente, actor) {
  const id = entero(idTurno);
  if (!(id > 0)) throw falla('Turno no válido.');
  return ejecutar(async (cx) => {
    const filas = await repo.marcarAusencia(id, !!ausente, cx);
    if (!filas) throw falla('El turno no existe.', 404);
    await auditar(actor, 'AUSENCIA_ACTUALIZADA', 'Turno_del_Veterinario',
      `${ausente ? 'Marcó ausencia' : 'Retiró la ausencia'} del turno idTurno=${id}`, cx);
    return true;
  });
}

/** Registra una ausencia (Desde/Hasta/Motivo): marca como ausentes los turnos del veterinario cuyo día cae en el rango. */
async function registrarAusencia(d, actor) {
  const idVeterinario = entero(d.idVeterinario);
  const desde = texto(d.Desde);
  const hasta = texto(d.Hasta) || desde;
  const FECHA = /^\d{4}-\d{2}-\d{2}$/;
  if (!(idVeterinario > 0) || !FECHA.test(desde) || !FECHA.test(hasta)) throw falla('Complete todos los campos obligatorios');
  const ini = new Date(`${desde}T12:00:00`);
  const fin = new Date(`${hasta}T12:00:00`);
  if (Number.isNaN(ini.getTime()) || Number.isNaN(fin.getTime()) || fin < ini) throw falla('La fecha final debe ser posterior o igual a la inicial.');
  const dias = new Set();
  for (let f = new Date(ini); f <= fin && dias.size < 7; f.setDate(f.getDate() + 1)) dias.add(DIAS[(f.getDay() + 6) % 7]);
  return ejecutar(async (cx) => {
    const turnosVet = (await repo.listarTurnos(cx)).filter((t) => t.idVeterinario === idVeterinario && dias.has(t.DiaSemana));
    if (turnosVet.length === 0) throw falla('El veterinario no tiene turnos en las fechas indicadas.', 409);
    for (const t of turnosVet) await repo.marcarAusencia(t.idTurno, true, cx);
    await auditar(actor, 'AUSENCIA_ACTUALIZADA', 'Turno_del_Veterinario',
      `Registró ausencia de idVeterinario=${idVeterinario} del ${desde} al ${hasta}${texto(d.Motivo) ? ` (${texto(d.Motivo).slice(0, 150)})` : ''}`, cx);
    return turnosVet.length;
  });
}

/** Citas activas futuras que caen en días de ausencia, por veterinario: { idVeterinario: total }. */
async function citasAfectadas(turnos) {
  const filas = await repo.contarCitasActivasPorVeterinario();
  const dow = { Domingo: 1, Lunes: 2, Martes: 3, 'Miércoles': 4, Jueves: 5, Viernes: 6, 'Sábado': 7 };
  const ausentes = new Set(turnos.filter((t) => t.EstadoAusencia).map((t) => `${t.idVeterinario}|${dow[t.DiaSemana]}`));
  const out = {};
  filas.forEach((f) => { if (ausentes.has(`${f.idVeterinario}|${f.diaSemana}`)) out[f.idVeterinario] = (out[f.idVeterinario] || 0) + Number(f.total); });
  return out;
}

// ---------------------------------------------------------------- Servicios (UI-30)
/** Devuelve [servicios, categorias] para la vista. */
async function servicios() { return Promise.all([repo.listarServicios(), repo.listarCategorias()]); }

function validarServicio(d) {
  const idCategoria = entero(d.idCategoria);
  const duracion = entero(d.DuracionEstimada);
  if (!(idCategoria > 0) || !(duracion > 0)) throw falla('Seleccione la categoría y duración estimada (mayor que 0 minutos).');
  if (!texto(d.Nombre)) throw falla('Indique el nombre del servicio.');
  return { idCategoria, Nombre: texto(d.Nombre), Descripcion: opcional(d.Descripcion), DuracionEstimada: duracion };
}

async function guardarServicio(d, actor) {
  const s = validarServicio(d);
  const idServicio = d.idServicio ? entero(d.idServicio) : null;
  if (d.idServicio && !(idServicio > 0)) throw falla('Servicio no válido.');
  return ejecutar(async (cx) => {
    if (idServicio) {
      const filas = await repo.actualizarServicio({ ...s, idServicio }, cx);
      if (!filas) throw falla('El servicio no existe.', 404);
      await auditar(actor, 'SERVICIO_ACTUALIZADO', 'Servicio', `Actualizó el servicio idServicio=${idServicio} (${s.Nombre})`, cx);
      return idServicio;
    }
    const nuevo = await repo.crearServicio(s, cx);
    await auditar(actor, 'SERVICIO_CREADO', 'Servicio', `Creó el servicio idServicio=${nuevo} (${s.Nombre})`, cx);
    return nuevo;
  }).catch((err) => {
    if (err && err.code === 'ER_NO_REFERENCED_ROW_2') throw falla('La categoría seleccionada no existe.');
    throw err;
  });
}

async function estadoServicio(idServicio, activo, actor) {
  const id = entero(idServicio);
  if (!(id > 0)) throw falla('Servicio no válido.');
  return ejecutar(async (cx) => {
    const filas = await repo.estadoServicio(id, !!activo, cx);
    if (!filas) throw falla('El servicio no existe.', 404);
    await auditar(actor, activo ? 'SERVICIO_ACTIVADO' : 'SERVICIO_DESACTIVADO', 'Servicio',
      `${activo ? 'Activó' : 'Desactivó'} el servicio idServicio=${id}`, cx);
    return true;
  });
}

// ---------------------------------------------------------------- Vacunas (UI-32)
async function vacunas() { return repo.listarVacunas(); }

async function guardarVacuna(d, actor) {
  if (!texto(d.Nombre) || !texto(d.EspecieDestinada)) throw falla('Nombre y especie son obligatorios.');
  const v = {
    Nombre: texto(d.Nombre), EspecieDestinada: texto(d.EspecieDestinada),
    PeriodoRefuerzoSugerido: opcional(d.PeriodoRefuerzoSugerido),
    DosisSugerida: opcional(d.DosisSugerida), ViaAdministracion: opcional(d.ViaAdministracion),
  };
  const idVacuna = d.idVacuna ? entero(d.idVacuna) : null;
  if (d.idVacuna && !(idVacuna > 0)) throw falla('Vacuna no válida.');
  try {
    return await ejecutar(async (cx) => {
      if (idVacuna) {
        const filas = await repo.actualizarVacuna({ ...v, idVacuna }, cx);
        if (!filas) throw falla('La vacuna no existe.', 404);
        await auditar(actor, 'VACUNA_ACTUALIZADA', 'Vacuna', `Actualizó la vacuna idVacuna=${idVacuna} (${v.Nombre})`, cx);
        return idVacuna;
      }
      const nueva = await repo.crearVacuna(v, cx);
      await auditar(actor, 'VACUNA_CREADA', 'Vacuna', `Creó la vacuna idVacuna=${nueva} (${v.Nombre})`, cx);
      return nueva;
    });
  } catch (err) {
    return traducirDuplicado(err, 'Ya existe una vacuna con ese nombre.');
  }
}

module.exports = {
  cuentas, crearCuenta, cambiarEstadoCuenta, editarCuenta,
  turnos, guardarTurno, ausencia, registrarAusencia, citasAfectadas,
  servicios, guardarServicio, estadoServicio,
  vacunas, guardarVacuna,
};
