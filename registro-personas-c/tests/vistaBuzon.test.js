'use strict';
// Comprueba que la vista del buzon (UI-04) se dibuja bien con los datos del servicio.
const path = require('path');
const ejs = require('ejs');

const vista = path.join(__dirname, '..', 'src', 'presentacion', 'vistas', 'notificaciones', 'buzon.ejs');
const datos = (avisos, extra = {}) => ({
  titulo: 'Buzón de notificaciones', csrfToken: 'abc123', usuario: { nombre: 'Ana López', rol: 'Recepcionista' },
  avisos, filtroActual: 'Pendiente', mensajeVacio: 'No tiene notificaciones pendientes.', ...extra,
});
const aviso = (extra = {}) => ({
  idNotificacion: 7, Tipo: 'Cancelación de cita', estado: 'Pendiente', atendible: true, titulo: 'Cancelación de cita (Max)',
  fechaHora: '04/12/2026 14:15', fechaCita: '05/12/2026 10:30', propietario: 'Carlos Ruiz', realizadoPor: 'Rosa Gómez',
  detalle: 'Cita cancelada: no puede asistir', urlDestino: '/citas/agenda', textoAccion: 'Ir a la agenda', ...extra,
});

test('muestra quien lo realizo, el nombre del usuario y el boton de atender', async () => {
  const html = await ejs.renderFile(vista, datos([aviso()]));
  expect(html).toContain('Realizado por: <strong>Rosa Gómez</strong>');
  expect(html).toContain('Ana López');
  expect(html).toContain('btn-marcar-atendida');
  expect(html).toContain('data-id="7"');
  expect(html).toContain('data-csrf="abc123"');
});
test('un aviso atendido no tiene boton', async () => {
  const html = await ejs.renderFile(vista, datos([aviso({ estado: 'Atendida', atendible: false })]));
  expect(html).not.toContain('btn-marcar-atendida');
  expect(html).toContain('Atendida');
});
test('sin avisos muestra el mensaje de vacio', async () => {
  expect(await ejs.renderFile(vista, datos([]))).toContain('No tiene notificaciones pendientes.');
});
test('escapa el HTML de los textos (no se puede inyectar codigo)', async () => {
  const html = await ejs.renderFile(vista, datos([aviso({ detalle: '<img src=x onerror=alert(1)>', propietario: '<b>x</b>' })]));
  expect(html).not.toContain('<img src=x');
  expect(html).not.toContain('<b>x</b>');
});
