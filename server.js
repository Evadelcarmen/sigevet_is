'use strict';
const config = require('./src/config');
const crearApp = require('./src/app');
const { pool, probarConexion } = require('./src/datos/conexion');
const { iniciarTareasProgramadas } = require('./src/logica/notificaciones/cronNotificaciones');

const app = crearApp();

const servidor = app.listen(config.puerto, config.ip, async () => {
  console.log(`[SIGEVET] Escuchando en ${config.ip}:${config.puerto} (${config.entorno})`);
  try {
    await probarConexion();
    console.log('[SIGEVET] Conexion a la base de datos correcta.');
    iniciarTareasProgramadas();
  } catch (err) {
    console.error('[SIGEVET] No se pudo conectar a la base de datos:', err.message);
  }
});

function apagar(senal) {
  console.log(`[SIGEVET] ${senal} recibido, cerrando...`);
  servidor.close(async () => {
    await pool.end().catch(() => {});
    process.exit(0)
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', () => apagar('SIGTERM'));
process.on('SIGINT', () => apagar('SIGINT'));

// RNF-33: errores tecnicos al registro del servidor (aparte de la bitacora).
process.on('unhandledRejection', (motivo) => console.error('[SIGEVET] unhandledRejection:', motivo));
process.on('uncaughtException', (err) => {
  console.error('[SIGEVET] uncaughtException:', err);
  process.exit(1); // el administrador de procesos de alwaysdata lo reinicia
});
