'use strict';
// RNF-15: todo POST necesita el token de la sesion.
const { csrf } = require('../src/presentacion/middleware/csrf');
const llamar = (req) => { const res = { locals: {} }; let arg; csrf(req, res, (a) => { arg = a; }); return { res, arg }; };

test('GET pasa y publica el token para las vistas', () => {
  const { res, arg } = llamar({ method: 'GET', session: {}, get: () => '' });
  expect(arg).toBeUndefined();
  expect(res.locals.csrfToken).toHaveLength(48);
});
test('POST sin token es rechazado con 403', () => {
  expect(llamar({ method: 'POST', session: {}, body: {}, get: () => '' }).arg.status).toBe(403);
});
test('POST con token incorrecto es rechazado', () => {
  const req = { method: 'POST', session: { csrf: 'a'.repeat(48) }, body: { _csrf: 'b'.repeat(48) }, get: () => '' };
  expect(llamar(req).arg.status).toBe(403);
});
test('POST con el token de la sesion pasa (campo _csrf o cabecera)', () => {
  const t = 'c'.repeat(48);
  expect(llamar({ method: 'POST', session: { csrf: t }, body: { _csrf: t }, get: () => '' }).arg).toBeUndefined();
  expect(llamar({ method: 'POST', session: { csrf: t }, body: {}, get: (h) => (h === 'x-csrf-token' ? t : '') }).arg).toBeUndefined();
});
