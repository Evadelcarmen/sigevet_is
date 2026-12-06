'use strict';
require('dotenv').config();
const { pool } = require('./src/datos/conexion');
const { ejecutar } = require('./src/datos/unidadDeTrabajo');
const repo = require('./src/datos/repositorios/citasRepositorio');

async function main() {
  // Parte 1: las consultas corren sin error de SQL
  console.log('listar:', (await repo.listar()).length);
  console.log('ocupadas:', (await repo.listarOcupadasDelDia(1, '2026-12-10')).length);
  console.log('traslape:', (await repo.buscarTraslape({ idVeterinario: 1, fecha: '2026-12-10', hora: '09:00', duracion: 30 })).length);
  console.log('revisiones:', (await repo.listarRevisionesPendientes({ hasta: '2026-12-31' })).length);

  // Parte 2: crea datos de prueba y deshace todo al final (rollback)
  try {
    await ejecutar(async (cx) => {
      const id = async (sql, p) => (await cx.query(sql, p))[0].insertId;
      const uV = await id("INSERT INTO Usuario (idRol, correo, nombrecompleto, contrasena, Estado) VALUES ((SELECT idRol FROM Rol LIMIT 1), 'vet.prueba@x.com', 'Vet Prueba', 'x', TRUE)", {});
      const uP = await id("INSERT INTO Usuario (idRol, correo, nombrecompleto, contrasena, Estado) VALUES ((SELECT idRol FROM Rol LIMIT 1), 'prop.prueba@x.com', 'Prop Prueba', 'x', TRUE)", {});
      const idVeterinario = await id("INSERT INTO Veterinario (idUsuario, cedula) VALUES (:u, 'CED-PRUEBA')", { u: uV });
      const idPropietario = await id("INSERT INTO Propietario (idUsuario, telefono, Domicilio) VALUES (:u, '9610000000', 'Calle 1')", { u: uP });
      const idPaciente = await id("INSERT INTO Paciente (idPropietario, Nombre, Especie) VALUES (:p, 'Firulais', 'Perro')", { p: idPropietario });
      const idServicio = await id("INSERT INTO Servicio (idCategoria, Nombre, DuracionEstimada) VALUES ((SELECT idCategoria FROM Categoria_Servicio LIMIT 1), 'Consulta general', 30)", {});

      const idCita = await repo.crear({ idPaciente, idPropietario, idVeterinario, idServicio, fecha: '2026-12-10', hora: '09:00', motivo: 'Prueba', estado: repo.ESTADO.CONFIRMADA }, cx);
      const t = async (hora) => (await repo.buscarTraslape({ idVeterinario, fecha: '2026-12-10', hora, duracion: 30 }, cx)).length;

      console.log('buscarPorId:', await repo.buscarPorId(idCita, cx));
      console.log('09:15 (debe ser 1):', await t('09:15'));
      console.log('08:45 (debe ser 1):', await t('08:45'));
      console.log('09:30 (debe ser 0):', await t('09:30'));
      await repo.cambiarEstado(idCita, repo.ESTADO.CANCELADA, cx);
      console.log('09:15 tras cancelar (debe ser 0):', await t('09:15'));
      throw new Error('ROLLBACK_PRUEBA');
    });
  } catch (e) {
    if (e.message !== 'ROLLBACK_PRUEBA') throw e;
    console.log('Listo: se deshicieron los datos de prueba.');
  }
}

main().catch((e) => console.error('FALLO:', e)).finally(() => pool.end());