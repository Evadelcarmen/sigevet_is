'use strict';
// Respaldo de la base con mysqldump, comprimido y con permisos privados (RNF-18).
// - La contrasena viaja en la variable MYSQL_PWD, nunca en la linea de comandos.
// - Conserva solo los ultimos N respaldos (RESPALDO_CONSERVAR).
// Uso manual:  npm run bd:respaldo
// Tambien lo puede llamar node-cron:  const { respaldar } = require('./scripts/respaldo');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');
const { spawn, spawnSync } = require('child_process');
const { bd, respaldo } = require('../src/config');

const RAIZ = path.join(__dirname, '..');

function elegirBinario(candidatos) {
  for (const nombre of candidatos) {
    const r = spawnSync(nombre, ['--version'], { stdio: 'ignore' });
    if (!r.error) return nombre;
  }
  throw new Error(`No se encontro ninguno de estos programas: ${candidatos.join(', ')}`);
}

function marcaDeTiempo(fecha = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}${p(fecha.getMonth() + 1)}${p(fecha.getDate())}_${p(fecha.getHours())}${p(fecha.getMinutes())}`;
}

function rotar(carpeta) {
  const archivos = fs.readdirSync(carpeta)
    .filter((f) => /^sigevet_\d{8}_\d{4}\.sql\.gz$/.test(f))
    .sort()
    .reverse();
  archivos.slice(respaldo.conservar).forEach((f) => fs.unlinkSync(path.join(carpeta, f)));
}

async function respaldar() {
  const carpeta = path.resolve(RAIZ, respaldo.carpeta);
  fs.mkdirSync(carpeta, { recursive: true, mode: 0o700 });
  const destino = path.join(carpeta, `sigevet_${marcaDeTiempo()}.sql.gz`);
  const programa = elegirBinario(['mysqldump', 'mariadb-dump']);

  const args = [
    '-h', bd.host, '-P', String(bd.port), '-u', bd.user,
    '--single-transaction', '--routines', '--no-tablespaces',
    '--default-character-set=utf8mb4', bd.database,
  ];

  // El mysqldump 8 consulta una tabla que MariaDB no tiene (COLUMN_STATISTICS) y falla.
  // Solo ese programa entiende la opcion que lo evita; mariadb-dump no la necesita.
  const ayuda = spawnSync(programa, ['--help'], { encoding: 'utf8' });
  if (/column-statistics/.test(`${ayuda.stdout || ''}`)) {
    args.unshift('--column-statistics=0');
  }

  const dump = spawn(programa, args, {
    env: { ...process.env, MYSQL_PWD: bd.password },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let errores = '';
  dump.stderr.on('data', (d) => { errores += d; });

  const terminado = new Promise((resolver, rechazar) => {
    dump.on('error', rechazar);
    dump.on('close', (codigo) => (codigo === 0
      ? resolver()
      : rechazar(new Error(`${programa} termino con codigo ${codigo}: ${errores.trim()}`))));
  });
  const escrito = pipeline(dump.stdout, zlib.createGzip(), fs.createWriteStream(destino, { mode: 0o600 }));

  try {
    await Promise.all([terminado, escrito]);
  } catch (err) {
    fs.rmSync(destino, { force: true }); // no dejar un respaldo incompleto
    throw err;
  }

  rotar(carpeta);
  const kb = Math.round(fs.statSync(destino).size / 1024);
  console.log(`[respaldo] ${path.basename(destino)} (${kb} KB)`);
  return destino;
}

module.exports = { respaldar };

if (require.main === module) {
  respaldar().catch((err) => {
    console.error('[respaldo] ERROR:', err.message);
    process.exit(1);
  });
}
