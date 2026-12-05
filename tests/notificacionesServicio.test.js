'use strict';
// Cola de correos a propietarios (Observador): RF-40, RNF-16, RNF-21.
jest.mock('../src/datos/repositorios/notificacionRepositorio', () => ({
  ESTADO: { PENDIENTE: 'Pendiente', ENVIADA: 'Enviado', ERROR: 'Error' },
  insertar: jest.fn().mockResolvedValue(1), pendientesDeEnvio: jest.fn(), marcar: jest.fn().mockResolvedValue(undefined),
  encolarRecordatoriosDeManana: jest.fn().mockResolvedValue(3),
}));
jest.mock('../src/logica/adaptadores/correoAdaptador', () => ({ enviarCorreo: jest.fn(), correoConfigurado: jest.fn() }));

const repo = require('../src/datos/repositorios/notificacionRepositorio');
const { enviarCorreo } = require('../src/logica/adaptadores/correoAdaptador');
const servicio = require('../src/logica/notificaciones/notificacionesServicio');

const aviso = (extra = {}) => ({
  idNotificacion: 1, Tipo: 'Cita confirmada', propietario: 'Carlos Ruiz', correo: 'carlos@ejemplo.com',
  mascota: 'Max', servicio: 'Consulta general', Fecha: '2026-12-05', Hora: '10:30:00', medico: 'Dr. Jorge Pérez', ...extra,
});

beforeEach(() => { enviarCorreo.mockResolvedValue(true); });

describe('construirCorreo', () => {
  test('incluye mascota, servicio, fecha, hora y medico (RF-40)', () => {
    const { asunto, texto } = servicio.construirCorreo(aviso());
    expect(asunto).toBe('SIGEVET - Cita confirmada');
    ['Mascota: Max', 'Servicio: Consulta general', 'Fecha: 05/12/2026', 'Hora: 10:30', 'Médico: Dr. Jorge Pérez'].forEach((t) => expect(texto).toContain(t));
  });
  test('escapa el HTML de los nombres', () => {
    const { html } = servicio.construirCorreo(aviso({ propietario: '<script>x</script>', mascota: 'A&B' }));
    expect(html).not.toContain('<script>');
    expect(html).toContain('A&amp;B');
  });
  test('un aviso sin cita no inventa datos de cita', () => {
    const { texto } = servicio.construirCorreo(aviso({ mascota: null }));
    expect(texto).not.toContain('Mascota:');
  });
});

describe('procesarCola', () => {
  test('envia los pendientes y los marca como Enviado', async () => {
    repo.pendientesDeEnvio.mockResolvedValue([aviso()]);
    expect(await servicio.procesarCola()).toBe(1);
    expect(enviarCorreo.mock.calls[0][0].para).toBe('carlos@ejemplo.com');
    expect(repo.marcar).toHaveBeenCalledWith(1, 'Enviado');
  });
  test('si un correo falla, lo marca Error y sigue con los demas (RNF-21)', async () => {
    repo.pendientesDeEnvio.mockResolvedValue([aviso({ idNotificacion: 1 }), aviso({ idNotificacion: 2 })]);
    enviarCorreo.mockRejectedValue(new Error('SMTP caido'));
    expect(await servicio.procesarCola()).toBe(0);
    expect(repo.marcar).toHaveBeenCalledWith(1, 'Error');
    expect(repo.marcar).toHaveBeenCalledWith(2, 'Error');
  });
  test('dos corridas al mismo tiempo no mandan el mismo correo dos veces', async () => {
    repo.pendientesDeEnvio.mockResolvedValue([aviso()]);
    const [a, b] = await Promise.all([servicio.procesarCola(), servicio.procesarCola()]);
    expect(a + b).toBe(1);
    expect(enviarCorreo).toHaveBeenCalledTimes(1);
  });
  test('despues de terminar puede volver a correr', async () => {
    repo.pendientesDeEnvio.mockResolvedValue([]);
    await servicio.procesarCola();
    expect(await servicio.procesarCola()).toBe(0);
  });
});

test('encolar y recordatorios delegan en el repositorio', async () => {
  await servicio.encolar({ idPropietario: 1, tipo: servicio.TIPO.CITA_CANCELADA }, { cx: true });
  expect(repo.insertar.mock.calls[0][0].tipo).toBe('Cita cancelada');
  expect(await servicio.encolarRecordatorios()).toBe(3);
});
