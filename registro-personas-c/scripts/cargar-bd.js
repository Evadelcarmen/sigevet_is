'use strict';
// Carga database/schema.sql y database/seed.sql en la base indicada en el .env.
// Es seguro repetirlo: el esquema usa CREATE TABLE IF NOT EXISTS y el seed INSERT IGNORE.
// No borra ni crea bases de datos (alwaysdata no lo permite al usuario de la app).
//
// Uso:  npm run bd:cargar            (esquema + datos iniciales)
//       node scripts/cargar-bd.js --solo-esquema
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { bd } = require('../src/config');

const TABLAS_ESPERADAS = 17;

async function main() {
  const soloEsquema = process.argv.includes('--solo-esquema');
  const archivos = ['schema.sql'].concat(soloEsquema ? [] : ['seed.sql']);

  const cx = await mysql.createConnection({
    host: bd.host, port: bd.port, user: bd.user, password: bd.password,
    database: bd.database, multipleStatements: true, charset: 'utf8mb4',
  });

  try {
    for (const nombre of archivos) {
      const sql = fs.readFileSync(path.join(__dirname, '..', 'database', nombre), 'utf8');
      await cx.query(sql);
      console.log(`OK  ${nombre}`);
    }
    const [filas] = await cx.query(
      'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = ?', [bd.database]);
    const n = filas[0].n;
    console.log(`Tablas en ${bd.database}: ${n} (esperadas: ${TABLAS_ESPERADAS})`);
    if (n !== TABLAS_ESPERADAS) {
      console.warn('AVISO: el numero de tablas no coincide con el diseno; revisa el esquema.');
      process.exitCode = 1;
    }
  } finally {
    await cx.end();
  }
}

main().catch((err) => {
  console.error('ERROR al cargar la base:', err.message);
  process.exit(1);
});
