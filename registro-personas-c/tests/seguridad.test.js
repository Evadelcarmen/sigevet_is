'use strict';
// RNF-07 (mensajes sin revelar cuentas), RNF-08 (bloqueo 5 intentos / 15 min).
jest.mock('../src/datos/repositorios/usuarioRepositorio', () => ({ buscarPorCorreo: jest.fn(), buscarPorId: jest.fn(), actualizarContrasena: jest.fn() }));
jest.mock('../src/datos/repositorios/titularidadRepositorio', () => ({ esDuenoDePaciente: jest.fn(), esDuenoDeCita: jest.fn() }));
jest.mock('../src/datos/repositorios/bitacoraRepositorio', () => ({ insertar: jest.fn().mockResolvedValue(undefined), ultimoEventoDe: jest.fn().mockResolvedValue(null) }));

const usuarios = require('../src/datos/repositorios/usuarioRepositorio');
const bitacoraRepo = require('../src/datos/repositorios/bitacoraRepositorio');
const seguridad = require('../src/logica/seguridad/seguridadServicio');

const CORREO = 'ana@correo.com';
const CLAVE = 'Correcta123';
let hash;
const usuarioBD = (extra = {}) => ({ idUsuario: 7, correo: CORREO, nombrecompleto: 'Ana López', contrasena: hash, Estado: 1, rol: 'Recepcionista', ...extra });
const tiposRegistrados = () => bitacoraRepo.insertar.mock.calls.map((c) => c[0].tipoEvento);

beforeAll(async () => { hash = await seguridad.cifrarContrasena(CLAVE); });
beforeEach(() => { seguridad.reiniciarIntentos(); usuarios.buscarPorCorreo.mockResolvedValue(usuarioBD()); bitacoraRepo.ultimoEventoDe.mockResolvedValue(null); });

describe('contraseñas', () => {
  test('exige minimo 8 caracteres (RNF-07)', () => {
    expect(seguridad.contrasenaValida('1234567')).toBe(false);
    expect(seguridad.contrasenaValida('12345678')).toBe(true);
    expect(seguridad.contrasenaValida(undefined)).toBe(false);
  });
  test('se guarda cifrada, nunca en texto plano', async () => {
    expect(hash).not.toBe(CLAVE);
    expect(await seguridad.verificarContrasena(CLAVE, hash)).toBe(true);
    expect(await seguridad.verificarContrasena('otra', hash)).toBe(false);
  });
});

describe('autenticar', () => {
  test('credenciales correctas devuelven el usuario con su rol', async () => {
    const r = await seguridad.autenticar(CORREO, CLAVE);
    expect(r.ok).toBe(true);
    expect(r.usuario).toEqual({ idUsuario: 7, correo: CORREO, nombre: 'Ana López', rol: 'Recepcionista' });
    expect(r.usuario.contrasena).toBeUndefined();
  });

  test('correo inexistente y contraseña incorrecta dan el mismo motivo (no revela cuentas)', async () => {
    usuarios.buscarPorCorreo.mockResolvedValue(null);
    const a = await seguridad.autenticar('nadie@correo.com', CLAVE);
    usuarios.buscarPorCorreo.mockResolvedValue(usuarioBD());
    const b = await seguridad.autenticar(CORREO, 'incorrecta1');
    expect(a).toEqual({ ok: false, motivo: 'credenciales' });
    expect(b).toEqual({ ok: false, motivo: 'credenciales' });
  });

  test('un correo inexistente no escribe en la bitacora (idUsuario es obligatorio)', async () => {
    usuarios.buscarPorCorreo.mockResolvedValue(null);
    await seguridad.autenticar('nadie@correo.com', CLAVE);
    expect(bitacoraRepo.insertar).not.toHaveBeenCalled();
  });

  test('una contraseña incorrecta queda en la bitacora', async () => {
    await seguridad.autenticar(CORREO, 'incorrecta1');
    expect(tiposRegistrados()).toEqual(['INTENTO_FALLIDO']);
    expect(bitacoraRepo.insertar.mock.calls[0][0].idUsuario).toBe(7);
  });

  test('la cuenta inactiva solo se revela con la contraseña correcta', async () => {
    usuarios.buscarPorCorreo.mockResolvedValue(usuarioBD({ Estado: 0 }));
    expect(await seguridad.autenticar(CORREO, 'incorrecta1')).toEqual({ ok: false, motivo: 'credenciales' });
    expect(await seguridad.autenticar(CORREO, CLAVE)).toEqual({ ok: false, motivo: 'inactiva' });
    expect(tiposRegistrados()).toContain('ACCESO_DENEGADO');
  });
});

describe('bloqueo por intentos fallidos (RNF-08)', () => {
  const fallar = (n) => Promise.all(Array.from({ length: n }, () => seguridad.autenticar(CORREO, 'incorrecta1')));

  test('4 fallos no bloquean; el 5.º bloquea', async () => {
    for (let i = 1; i <= 4; i += 1) expect((await seguridad.autenticar(CORREO, 'incorrecta1')).motivo).toBe('credenciales');
    expect((await seguridad.autenticar(CORREO, 'incorrecta1')).motivo).toBe('bloqueada');
    expect(seguridad.estaBloqueado(CORREO)).toBe(true);
  });

  test('bloqueada: rechaza incluso con la contraseña correcta', async () => {
    for (let i = 0; i < 5; i += 1) await seguridad.autenticar(CORREO, 'incorrecta1');
    expect(await seguridad.autenticar(CORREO, CLAVE)).toEqual({ ok: false, motivo: 'bloqueada' });
  });

  test('el bloqueo queda en la bitacora', async () => {
    for (let i = 0; i < 5; i += 1) await seguridad.autenticar(CORREO, 'incorrecta1');
    expect(tiposRegistrados()).toContain('CUENTA_BLOQUEADA');
  });

  test('el bloqueo dura 15 minutos y luego se levanta solo', async () => {
    for (let i = 0; i < 5; i += 1) await seguridad.autenticar(CORREO, 'incorrecta1');
    const ahora = Date.now();
    expect(seguridad.BLOQUEO_MS).toBe(15 * 60 * 1000);
    expect(seguridad.estaBloqueado(CORREO, ahora + 14 * 60 * 1000)).toBe(true);
    expect(seguridad.estaBloqueado(CORREO, ahora + 15 * 60 * 1000 + 1000)).toBe(false);
  });

  test('un inicio de sesion correcto reinicia el contador', async () => {
    await fallar(1); await seguridad.autenticar(CORREO, 'incorrecta1');
    await seguridad.autenticar(CORREO, 'incorrecta1'); await seguridad.autenticar(CORREO, 'incorrecta1');
    expect((await seguridad.autenticar(CORREO, CLAVE)).ok).toBe(true);
    for (let i = 0; i < 4; i += 1) expect((await seguridad.autenticar(CORREO, 'incorrecta1')).motivo).toBe('credenciales');
  });

  test('el bloqueo de una cuenta no afecta a otra', async () => {
    for (let i = 0; i < 5; i += 1) await seguridad.autenticar(CORREO, 'incorrecta1');
    usuarios.buscarPorCorreo.mockResolvedValue(usuarioBD({ idUsuario: 8, correo: 'luis@correo.com' }));
    expect((await seguridad.autenticar('luis@correo.com', CLAVE)).ok).toBe(true);
  });
});

describe('contraseña temporal (RNF-07)', () => {
  test('una cuenta normal no tiene que cambiar su contraseña', async () => {
    expect((await seguridad.autenticar(CORREO, CLAVE)).cambioObligatorio).toBe(false);
  });
  test('si lo ultimo en la bitacora es CONTRASENA_TEMPORAL, el cambio es obligatorio', async () => {
    bitacoraRepo.ultimoEventoDe.mockResolvedValue('CONTRASENA_TEMPORAL');
    const r = await seguridad.autenticar(CORREO, CLAVE);
    expect(r.ok).toBe(true);
    expect(r.cambioObligatorio).toBe(true);
  });
  test('despues de CAMBIO_CONTRASENA ya no es obligatorio', async () => {
    bitacoraRepo.ultimoEventoDe.mockResolvedValue('CAMBIO_CONTRASENA');
    expect((await seguridad.autenticar(CORREO, CLAVE)).cambioObligatorio).toBe(false);
  });
  test('consulta solo los dos eventos que importan', async () => {
    await seguridad.autenticar(CORREO, CLAVE);
    expect(bitacoraRepo.ultimoEventoDe.mock.calls[0][1]).toEqual(['CONTRASENA_TEMPORAL', 'CAMBIO_CONTRASENA']);
  });
  test('si la bitacora no responde, el inicio de sesion falla (no se salta el cambio obligatorio)', async () => {
    bitacoraRepo.ultimoEventoDe.mockRejectedValue(new Error('BD caida'));
    await expect(seguridad.autenticar(CORREO, CLAVE)).rejects.toThrow();
  });
  test('la contraseña temporal generada cumple el minimo y no usa caracteres ambiguos', () => {
    for (let i = 0; i < 200; i += 1) {
      const t = seguridad.generarContrasenaTemporal();
      expect(t).toHaveLength(12);
      expect(seguridad.contrasenaValida(t)).toBe(true);
      expect(/[0OIl1]/.test(t)).toBe(false);
      expect(/[A-Z]/.test(t) && /[a-z]/.test(t) && /[2-9]/.test(t)).toBe(true);
    }
  });
});
