'use strict';
// RNF-07: el enlace de recuperacion vale 60 minutos y se usa una sola vez.
jest.mock('../src/datos/repositorios/usuarioRepositorio', () => ({ buscarPorId: jest.fn() }));
const usuarios = require('../src/datos/repositorios/usuarioRepositorio');
const tokens = require('../src/logica/seguridad/tokenServicio');

const base = { idUsuario: 5, correo: 'a@b.com', contrasena: '$hash$viejo', Estado: 1 };
const MIN = 60 * 1000;

beforeEach(() => usuarios.buscarPorId.mockResolvedValue({ ...base }));

test('un token recien creado es valido y devuelve al usuario', async () => {
  const u = await tokens.verificarToken(tokens.crearToken(base));
  expect(u.idUsuario).toBe(5);
});
test('vigencia de 60 minutos', async () => {
  expect(tokens.VIGENCIA_MS).toBe(60 * MIN);
  const ahora = Date.now();
  const t = tokens.crearToken(base, ahora);
  expect(await tokens.verificarToken(t, ahora + 59 * MIN)).not.toBeNull();
  expect(await tokens.verificarToken(t, ahora + 61 * MIN)).toBeNull();
});
test('un solo uso: al cambiar la contraseña el enlace deja de valer', async () => {
  const t = tokens.crearToken(base);
  usuarios.buscarPorId.mockResolvedValue({ ...base, contrasena: '$hash$nuevo' });
  expect(await tokens.verificarToken(t)).toBeNull();
});
test('rechaza una firma alterada', async () => {
  const [id, exp] = tokens.crearToken(base).split('.');
  expect(await tokens.verificarToken(`${id}.${exp}.firmafalsa`)).toBeNull();
});
test('rechaza cambiar el id o la expiracion del token', async () => {
  const [id, exp, firma] = tokens.crearToken(base).split('.');
  expect(await tokens.verificarToken(`6.${exp}.${firma}`)).toBeNull();
  expect(await tokens.verificarToken(`${id}.${Number(exp) + 99999999}.${firma}`)).toBeNull();
});
test('rechaza cuentas inactivas o inexistentes', async () => {
  const t = tokens.crearToken(base);
  usuarios.buscarPorId.mockResolvedValue({ ...base, Estado: 0 });
  expect(await tokens.verificarToken(t)).toBeNull();
  usuarios.buscarPorId.mockResolvedValue(null);
  expect(await tokens.verificarToken(t)).toBeNull();
});
test('rechaza basura', async () => {
  for (const x of [undefined, null, '', 'abc', 'a.b', 'a.b.c.d', 12345, 'x.y.z']) expect(await tokens.verificarToken(x)).toBeNull();
});
