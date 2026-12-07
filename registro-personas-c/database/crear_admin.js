'use strict';
// Crea el primer Administrador del sistema (necesario para poder entrar y crear las demas cuentas).
// Uso:  node database/crear_admin.js correo@dominio.com "Nombre Completo"
// La contraseña se pide por teclado (no se ve al escribir y no queda en el historial de la terminal).
const readline = require('readline');
const { ROLES } = require('../src/config/roles');
const seguridad = require('../src/logica/seguridad/seguridadServicio');
const usuarios = require('../src/datos/repositorios/usuarioRepositorio');
const { pool } = require('../src/datos/conexion');

function pedirContrasena(pregunta) {
  return new Promise((resolver) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (t) => { if (t.includes(pregunta)) rl.output.write(t); }; // oculta lo que se teclea
    rl.question(pregunta, (r) => { rl.close(); process.stdout.write('\n'); resolver(r); });
  });
}

async function main() {
  const [correo, ...resto] = process.argv.slice(2);
  const nombre = resto.join(' ').trim();
  if (!correo || !nombre) {
    console.error('Uso: node database/crear_admin.js correo@dominio.com "Nombre Completo"');
    process.exit(1);
  }
  const correoNormal = correo.trim().toLowerCase();

  if (await usuarios.buscarPorCorreo(correoNormal)) {
    console.error('Ya existe una cuenta con ese correo.');
    process.exit(1);
  }
  const clave = await pedirContrasena(`Contraseña (mínimo ${seguridad.LONGITUD_MINIMA} caracteres): `);
  if (!seguridad.contrasenaValida(clave)) {
    console.error(`La contraseña debe tener al menos ${seguridad.LONGITUD_MINIMA} caracteres.`);
    process.exit(1);
  }
  if (clave !== await pedirContrasena('Repite la contraseña: ')) {
    console.error('Las contraseñas no coinciden.');
    process.exit(1);
  }

  const id = await usuarios.crear({
    nombreRol: ROLES.ADMINISTRADOR, correo: correoNormal, nombrecompleto: nombre,
    contrasenaHash: await seguridad.cifrarContrasena(clave),
  });
  if (!id) { console.error('No se creó la cuenta: ¿ya cargaste el seed (npm run bd:cargar)?'); process.exit(1); }
  console.log(`Administrador creado (idUsuario ${id}). Ya puedes iniciar sesión con ${correoNormal}`);
}

main()
  .catch((e) => { console.error('ERROR:', e.message); process.exitCode = 1; })
  .finally(() => pool.end());
