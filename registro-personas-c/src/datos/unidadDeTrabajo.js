'use strict';
// Unidad de trabajo (RNF-20): ejecuta varios pasos como una sola transaccion.
// Si algo falla, no se guarda nada (rollback).
//
// Uso:
//   const { ejecutar } = require('../datos/unidadDeTrabajo');
//   await ejecutar(async (cx) => {
//     await cx.query('INSERT INTO ... VALUES (:a, :b)', { a, b });
//     await cx.query('UPDATE ... SET x = :x WHERE id = :id', { x, id });
//   });
// Los repositorios deben aceptar la conexion `cx` para participar en la transaccion.
const { pool } = require('./conexion');

async function ejecutar(trabajo) {
  const cx = await pool.getConnection();
  try {
    await cx.beginTransaction();
    const resultado = await trabajo(cx);
    await cx.commit();
    return resultado;
  } catch (err) {
    await cx.rollback().catch(() => {});
    throw err;
  } finally {
    cx.release();
  }
}

module.exports = { ejecutar };
