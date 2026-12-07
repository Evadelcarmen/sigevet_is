'use strict';
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const usuarios = require('../../datos/repositorios/usuarioRepositorio');
const titularidad = require('../../datos/repositorios/titularidadRepositorio');
const bitacora = require('./bitacoraServicio');

const COSTO_HASH = 10;
const LONGITUD_MINIMA = 8;            // RNF-07
const INTENTOS_MAXIMOS = 5;           // RNF-08
const BLOQUEO_MS = 15 * 60 * 1000;    // RNF-08

// Hash de relleno: se compara aunque el correo no exista, para que el tiempo de respuesta no delate
// si la cuenta existe (RNF-07: los errores no revelan si el correo existe).
const HASH_RELLENO = bcrypt.hashSync('relleno-sin-uso', COSTO_HASH);

async function cifrarContrasena(textoPlano) { return bcrypt.hash(textoPlano, COSTO_HASH); }
async function verificarContrasena(textoPlano, hash) { return bcrypt.compare(textoPlano, hash); }
function contrasenaValida(texto) { return typeof texto === 'string' && texto.length >= LONGITUD_MINIMA; }

// Contraseña temporal aleatoria (sin caracteres ambiguos como 0/O o 1/l/I). Cumple el minimo de RNF-07.
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
function generarContrasenaTemporal(largo = 12) {
  for (;;) {
    let t = '';
    for (let i = 0; i < largo; i += 1) t += ALFABETO[crypto.randomInt(ALFABETO.length)];
    if (/[A-Z]/.test(t) && /[a-z]/.test(t) && /[2-9]/.test(t)) return t;
  }
}

// RNF-07: la cuenta debe cambiar su contraseña si lo ultimo que paso fue asignarle una temporal.
// El estado se deduce de la bitacora (inalterable), porque la tabla Usuario no tiene un campo para esto.
async function debeCambiarContrasena(idUsuario, cx) {
  const ultimo = await bitacora.ultimoEventoDe(
    idUsuario, [bitacora.EVENTO.CONTRASENA_TEMPORAL, bitacora.EVENTO.CAMBIO_CONTRASENA], cx);
  return ultimo === bitacora.EVENTO.CONTRASENA_TEMPORAL;
}

// --- Bloqueo por intentos fallidos (RNF-08) ---
// Se guarda en memoria porque el diseno de la BD no tiene campos para esto; se pierde al reiniciar.
// Se cuenta por correo escrito (exista o no) para no revelar que cuentas existen.
const intentos = new Map(); // correo -> { fallos, bloqueadoHasta }

function estaBloqueado(correo, ahora = Date.now()) {
  const r = intentos.get(correo);
  if (!r || !r.bloqueadoHasta) return false;
  if (r.bloqueadoHasta > ahora) return true;
  intentos.delete(correo); // el bloqueo ya vencio: se desbloquea solo
  return false;
}

function registrarFallo(correo, ahora = Date.now()) {
  const r = intentos.get(correo) || { fallos: 0, bloqueadoHasta: 0 };
  r.fallos += 1;
  let bloqueoNuevo = false;
  if (r.fallos >= INTENTOS_MAXIMOS) { r.bloqueadoHasta = ahora + BLOQUEO_MS; r.fallos = 0; bloqueoNuevo = true; }
  intentos.set(correo, r);
  if (intentos.size > 5000) { // evita crecer sin limite
    for (const [k, v] of intentos) if (!v.bloqueadoHasta || v.bloqueadoHasta < ahora) intentos.delete(k);
  }
  return bloqueoNuevo;
}

function reiniciarIntentos() { intentos.clear(); } // para pruebas

/**
 * Inicio de sesion. Devuelve { ok:true, usuario } o { ok:false, motivo }
 * con motivo = 'credenciales' | 'inactiva' | 'bloqueada'.
 */
async function autenticar(correo, contrasenaPlana) {
  if (estaBloqueado(correo)) return { ok: false, motivo: 'bloqueada' }; // rechaza incluso con la contraseña correcta

  const u = await usuarios.buscarPorCorreo(correo);
  const valida = await verificarContrasena(contrasenaPlana, u ? u.contrasena : HASH_RELLENO);

  if (!u || !valida) {
    const bloqueoNuevo = registrarFallo(correo);
    if (u) { // la bitacora exige un usuario existente (idUsuario NOT NULL)
      await bitacora.registrarSinFallar({
        idUsuario: u.idUsuario, tipoEvento: bitacora.EVENTO.INTENTO_FALLIDO,
        entidadAfectada: 'Usuario', descripcion: 'Contraseña incorrecta en el inicio de sesión',
      });
      if (bloqueoNuevo) {
        await bitacora.registrarSinFallar({
          idUsuario: u.idUsuario, tipoEvento: bitacora.EVENTO.CUENTA_BLOQUEADA,
          entidadAfectada: 'Usuario', descripcion: 'Cuenta bloqueada 15 minutos tras 5 intentos fallidos',
        });
      }
    } else {
      console.warn(`[Seguridad] Intento de acceso con correo desconocido: ${correo}`);
    }
    return { ok: false, motivo: bloqueoNuevo ? 'bloqueada' : 'credenciales' };
  }

  // Contraseña correcta: solo aqui se informa que la cuenta esta inactiva.
  if (!u.Estado) {
    await bitacora.registrarSinFallar({
      idUsuario: u.idUsuario, tipoEvento: bitacora.EVENTO.ACCESO_DENEGADO,
      entidadAfectada: 'Usuario', descripcion: 'Intento de acceso con cuenta inactiva',
    });
    return { ok: false, motivo: 'inactiva' };
  }

  intentos.delete(correo);
  const cambioObligatorio = await debeCambiarContrasena(u.idUsuario);
  return { ok: true, cambioObligatorio, usuario: { idUsuario: u.idUsuario, correo: u.correo, nombre: u.nombrecompleto, rol: u.rol } };
}

// --- Titularidad (RNF-11) ---
const esDuenoDePaciente = (idUsuario, idPaciente) => titularidad.esDuenoDePaciente(idUsuario, idPaciente);
const esDuenoDeCita = (idUsuario, idCita) => titularidad.esDuenoDeCita(idUsuario, idCita);

module.exports = {
  LONGITUD_MINIMA, INTENTOS_MAXIMOS, BLOQUEO_MS,
  cifrarContrasena, verificarContrasena, contrasenaValida, generarContrasenaTemporal, debeCambiarContrasena,
  autenticar, estaBloqueado, registrarFallo, reiniciarIntentos,
  esDuenoDePaciente, esDuenoDeCita,
  // compatibilidad con el codigo anterior
  registrarBitacora: bitacora.registrar,
};
