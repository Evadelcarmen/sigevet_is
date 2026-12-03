'use strict';
// Restaura un respaldo .sql.gz sobre la base del .env (RNF-19).
// Reemplaza datos: exige la bandera --si para evitar accidentes.
// Uso:  node scripts/restaurar.js respaldos/sigevet_20261203_0200.sql.gz --si
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { spawn, spawnSync } = require('child_process');
const { bd } = require('../src/config');

function elegirBinario(candidatos) {
  for (const nombre of candidatos) {
    if (!spawnSync(nombre, ['--version'], { stdio: 'ignore' }).error) return nombre;
  }
  throw new Error(`No se encontro ninguno de estos programas: ${candidatos.join(', ')}`);
}

const archivo = process.argv[2];
if (!archivo || !process.argv.includes('--si')) {
  console.error('Uso: node scripts/restaurar.js <archivo.sql.gz> --si');
  process.exit(1);
}
const ruta = path.resolve(archivo);
if (!fs.existsSync(ruta)) {
  console.error(`No existe el archivo: ${ruta}`);
  process.exit(1);
}

const programa = elegirBinario(['mysql', 'mariadb']);
const cliente = spawn(programa,
  ['-h', bd.host, '-P', String(bd.port), '-u', bd.user, '--default-character-set=utf8mb4', bd.database],
  { env: { ...process.env, MYSQL_PWD: bd.password }, stdio: ['pipe', 'inherit', 'inherit'] });

fs.createReadStream(ruta).pipe(zlib.createGunzip()).pipe(cliente.stdin);
cliente.on('close', (codigo) => {
  console.log(codigo === 0 ? '[restaurar] Listo.' : `[restaurar] ERROR (codigo ${codigo})`);
  process.exit(codigo);
});
