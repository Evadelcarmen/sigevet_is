'use strict';
// RNF-07: alta de cuentas con contraseña temporal y cambio de contraseña.
jest.mock('../src/datos/unidadDeTrabajo', () => ({ ejecutar: jest.fn((trabajo) => trabajo({ cx: true })) }));
jest.mock('../src/datos/repositorios/usuarioRepositorio', () => ({
  buscarPorCorreo: jest.fn(), buscarPorId: jest.fn(), crear: jest.fn(), actualizarContrasena: jest.fn(),
}));
jest.mock('../src/datos/repositorios/titularidadRepositorio', () => ({ esDuenoDePaciente: jest.fn(), esDuenoDeCita: jest.fn() }));
jest.mock('../src/datos/repositorios/bitacoraRepositorio', () => ({ insertar: jest.fn().mockResolvedValue(undefined), ultimoEventoDe: jest.fn() }));

const usuarios = require('../src/datos/repositorios/usuarioRepositorio');
const bitacoraRepo = require('../src/datos/repositorios/bitacoraRepositorio');
const seguridad = require('../src/logica/seguridad/seguridadServicio');
const credenciales = require('../src/logica/seguridad/credencialesServicio');
const { ROLES } = require('../src/config/roles');

const ADMIN = { idUsuario: 1, nombre: 'Admin' };
const eventos = () => bitacoraRepo.insertar.mock.calls.map((c) => c[0]);

beforeEach(() => {
  usuarios.buscarPorCorreo.mockResolvedValue(null);
  usuarios.crear.mockResolvedValue(42);
  bitacoraRepo.insertar.mockResolvedValue(undefined);
});

describe('crearCuentaConTemporal', () => {
  test('crea la cuenta con una contraseña temporal CIFRADA y la devuelve una sola vez', async () => {
    const r = await credenciales.crearCuentaConTemporal(
      { nombreRol: ROLES.MEDICO, correo: '  Vet@Correo.com ', nombrecompleto: 'Dr. Vet', actor: ADMIN });
    expect(r.idUsuario).toBe(42);
    expect(seguridad.contrasenaValida(r.contrasenaTemporal)).toBe(true);
    const datos = usuarios.crear.mock.calls[0][0];
    expect(datos.correo).toBe('vet@correo.com');
    expect(datos.contrasenaHash).not.toBe(r.contrasenaTemporal);
    expect(await seguridad.verificarContrasena(r.contrasenaTemporal, datos.contrasenaHash)).toBe(true);
  });

  test('deja dos eventos: quien creo la cuenta y la marca de contraseña temporal de la cuenta nueva', async () => {
    await credenciales.crearCuentaConTemporal({ nombreRol: ROLES.RECEPCIONISTA, correo: 'a@b.com', nombrecompleto: 'A', actor: ADMIN });
    const [creada, temporal] = eventos();
    expect(creada.tipoEvento).toBe('CUENTA_CREADA');
    expect(creada.idUsuario).toBe(1);
    expect(temporal.tipoEvento).toBe('CONTRASENA_TEMPORAL');
    expect(temporal.idUsuario).toBe(42);
  });

  test('la descripcion de la bitacora no contiene la contraseña', async () => {
    const r = await credenciales.crearCuentaConTemporal({ nombreRol: ROLES.MEDICO, correo: 'a@b.com', nombrecompleto: 'A', actor: ADMIN });
    eventos().forEach((e) => expect(e.descripcion).not.toContain(r.contrasenaTemporal));
  });

  test('rechaza roles que no existen, correos repetidos y falta de actor, sin crear nada', async () => {
    await expect(credenciales.crearCuentaConTemporal({ nombreRol: 'Director', correo: 'a@b.com', nombrecompleto: 'A', actor: ADMIN })).rejects.toThrow();
    await expect(credenciales.crearCuentaConTemporal({ nombreRol: ROLES.MEDICO, correo: 'a@b.com', nombrecompleto: 'A' })).rejects.toThrow();
    usuarios.buscarPorCorreo.mockResolvedValue({ idUsuario: 9 });
    try { await credenciales.crearCuentaConTemporal({ nombreRol: ROLES.MEDICO, correo: 'a@b.com', nombrecompleto: 'A', actor: ADMIN }); } catch (e) { expect(e.status).toBe(409); }
    expect(usuarios.crear).not.toHaveBeenCalled();
  });

  test('si la bitacora falla, la operacion falla (la transaccion se revierte)', async () => {
    bitacoraRepo.insertar.mockRejectedValue(new Error('BD caida'));
    await expect(credenciales.crearCuentaConTemporal({ nombreRol: ROLES.MEDICO, correo: 'a@b.com', nombrecompleto: 'A', actor: ADMIN })).rejects.toThrow();
  });
});

describe('asignarTemporal', () => {
  test('cambia la contraseña y deja la marca', async () => {
    usuarios.buscarPorId.mockResolvedValue({ idUsuario: 5, Estado: 1 });
    const r = await credenciales.asignarTemporal({ idUsuario: 5, actor: ADMIN });
    expect(usuarios.actualizarContrasena.mock.calls[0][0]).toBe(5);
    expect(await seguridad.verificarContrasena(r.contrasenaTemporal, usuarios.actualizarContrasena.mock.calls[0][1])).toBe(true);
    expect(eventos()[0].tipoEvento).toBe('CONTRASENA_TEMPORAL');
  });
  test('una cuenta inexistente da 404', async () => {
    usuarios.buscarPorId.mockResolvedValue(null);
    try { await credenciales.asignarTemporal({ idUsuario: 5, actor: ADMIN }); } catch (e) { expect(e.status).toBe(404); return; }
    throw new Error('debia fallar');
  });
});

describe('cambiarContrasena', () => {
  let hashActual;
  beforeAll(async () => { hashActual = await seguridad.cifrarContrasena('Temporal123'); });
  beforeEach(() => usuarios.buscarPorId.mockResolvedValue({ idUsuario: 5, Estado: 1, contrasena: hashActual }));

  test('una contraseña corta se rechaza sin tocar la base', async () => {
    expect(await credenciales.cambiarContrasena(5, '1234567')).toEqual({ ok: false, motivo: 'corta' });
    expect(usuarios.actualizarContrasena).not.toHaveBeenCalled();
  });
  test('no permite repetir la contraseña actual (la temporal)', async () => {
    expect(await credenciales.cambiarContrasena(5, 'Temporal123')).toEqual({ ok: false, motivo: 'igual' });
    expect(usuarios.actualizarContrasena).not.toHaveBeenCalled();
  });
  test('una contraseña nueva valida se guarda cifrada y queda CAMBIO_CONTRASENA en la bitacora', async () => {
    expect(await credenciales.cambiarContrasena(5, 'NuevaClave456')).toEqual({ ok: true });
    const guardado = usuarios.actualizarContrasena.mock.calls[0][1];
    expect(guardado).not.toBe('NuevaClave456');
    expect(await seguridad.verificarContrasena('NuevaClave456', guardado)).toBe(true);
    expect(eventos()[0]).toEqual({ idUsuario: 5, tipoEvento: 'CAMBIO_CONTRASENA', entidadAfectada: 'Usuario', descripcion: 'La persona cambió su contraseña' });
  });
  test('una cuenta inactiva no puede cambiarla', async () => {
    usuarios.buscarPorId.mockResolvedValue({ idUsuario: 5, Estado: 0, contrasena: hashActual });
    await expect(credenciales.cambiarContrasena(5, 'NuevaClave456')).rejects.toThrow();
  });
});
