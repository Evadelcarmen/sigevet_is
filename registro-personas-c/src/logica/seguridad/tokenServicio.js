'use strict';
// Enlace de recuperacion de contraseña (RNF-07): vigencia de 60 minutos y un solo uso.
// El diseno de la BD no tiene tabla de tokens, asi que el token es "sin estado": va firmado con HMAC e
// incluye el hash actual de la contraseña. Al cambiar la contraseña el hash cambia y el enlace deja de valer.
const crypto = require('crypto');
const config = require('../../config');
const usuarios = require('../../datos/repositorios/usuarioRepositorio');

const VIGENCIA_MS = 60 * 60 * 1000;

function firmar(idUsuario, expira, hashContrasena) {
  return crypto
    .createHmac('sha256', `recuperacion:${config.sesion.secreto}`)
    .update(`${idUsuario}.${expira}.${hashContrasena}`)
    .digest('base64url');
}

function crearToken(usuario, ahora = Date.now()) {
  const expira = ahora + VIGENCIA_MS;
  return `${usuario.idUsuario}.${expira}.${firmar(usuario.idUsuario, expira, usuario.contrasena)}`;
}

/** Devuelve el usuario si el token es valido, vigente y sin usar; si no, null. */
async function verificarToken(token, ahora = Date.now()) {
  if (typeof token !== 'string') return null;
  const partes = token.split('.');
  if (partes.length !== 3) return null;
  const idUsuario = Number(partes[0]);
  const expira = Number(partes[1]);
  if (!Number.isInteger(idUsuario) || !Number.isFinite(expira) || expira < ahora) return null;

  const u = await usuarios.buscarPorId(idUsuario);
  if (!u || !u.Estado) return null;

  const esperado = Buffer.from(firmar(idUsuario, expira, u.contrasena));
  const recibido = Buffer.from(partes[2]);
  if (esperado.length !== recibido.length || !crypto.timingSafeEqual(esperado, recibido)) return null;
  return u;
}

module.exports = { VIGENCIA_MS, crearToken, verificarToken };
