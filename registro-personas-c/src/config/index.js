'use strict';
// Lee el .env una sola vez y entrega la configuracion al resto del sistema.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

// RNF-23: una sola referencia horaria, la del servidor.
process.env.TZ = process.env.TZ || 'America/Mexico_City';

const entorno = process.env.NODE_ENV || 'development';
const produccion = entorno === 'production';

function requerida(nombre) {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta la variable ${nombre} en el .env`);
  return valor;
}

const entero = (nombre, porDefecto) => {
  const n = parseInt(process.env[nombre], 10);
  return Number.isNaN(n) ? porDefecto : n;
};

const config = {
  entorno,
  produccion,
  // alwaysdata entrega IP y PORT; en local se usa 0.0.0.0:3000
  ip: process.env.IP || '0.0.0.0',
  puerto: entero('PORT', 3000),
  forzarHttps: process.env.FORZAR_HTTPS === 'true',
  // URL publica del sitio, para armar los enlaces de los correos (recuperacion de contrasena)
  urlBase: (process.env.APP_URL || `http://localhost:${entero('PORT', 3000)}`).replace(/\/+$/, ''),

  bd: {
    host: requerida('DB_HOST'),
    port: entero('DB_PORT', 3306),
    user: requerida('DB_USER'),
    password: process.env.DB_PASSWORD || '',
    database: requerida('DB_NAME'),
    limiteConexiones: entero('DB_POOL', 4),
  },

  sesion: {
    secreto: requerida('SESSION_SECRET'),
    minutos: entero('SESSION_MINUTOS', 30),
  },

  correo: {
    host: process.env.SMTP_HOST || '',
    port: entero('SMTP_PORT', 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    seguro: process.env.SMTP_SEGURO === 'true',
    remitente: process.env.CORREO_REMITENTE || 'SIGEVET <no-responder@sigevet.local>',
  },

  respaldo: {
    carpeta: process.env.RESPALDO_DIR || 'respaldos',
    conservar: entero('RESPALDO_CONSERVAR', 14),
  },
};

if (produccion && config.sesion.secreto.startsWith('cambia-esto')) {
  throw new Error('SESSION_SECRET sigue con el valor de ejemplo; cambialo en produccion');
}

module.exports = Object.freeze(config);
