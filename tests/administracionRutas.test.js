'use strict';
// Recorrido real de /administracion con las vistas reales de B (sin base de datos: repositorios simulados).
const request = require('supertest');
const bcrypt = require('bcryptjs');

jest.mock('../src/datos/conexion', () => ({ pool: { query: jest.fn() }, probarConexion: jest.fn() }));
jest.mock('../src/datos/repositorios/usuarioRepositorio', () => ({ buscarPorCorreo: jest.fn(), buscarPorId: jest.fn(), actualizarContrasena: jest.fn(), crear: jest.fn() }));
jest.mock('../src/datos/unidadDeTrabajo', () => ({ ejecutar: jest.fn((trabajo) => trabajo({})) }));
jest.mock('../src/datos/repositorios/bitacoraRepositorio', () => ({ ultimoEventoDe: jest.fn().mockResolvedValue(null), insertar: jest.fn().mockResolvedValue(undefined), listar: jest.fn().mockResolvedValue([]), tiposDeEvento: jest.fn().mockResolvedValue([]) }));
jest.mock('../src/datos/repositorios/administracionRepositorio', () => ({
  listarCuentas: jest.fn().mockResolvedValue([{ idUsuario: 2, correo: 'r@c.com', nombrecompleto: 'Rita', Estado: 1, rol: 'Recepcionista' }]),
  cambiarEstadoCuenta: jest.fn().mockResolvedValue(1), crearVeterinario: jest.fn().mockResolvedValue(1),
  listarVeterinarios: jest.fn().mockResolvedValue([{ idVeterinario: 1, nombrecompleto: 'Dra. Vet', cedula: 'C1' }]),
  listarTurnos: jest.fn().mockResolvedValue([]), crearTurno: jest.fn().mockResolvedValue(5), actualizarTurno: jest.fn().mockResolvedValue(1), marcarAusencia: jest.fn().mockResolvedValue(1), contarCitasActivasPorVeterinario: jest.fn().mockResolvedValue([]),
  listarCategorias: jest.fn().mockResolvedValue([{ idCategoria: 1, NombreCategoria: 'Consulta General' }]),
  listarServicios: jest.fn().mockResolvedValue([]), crearServicio: jest.fn().mockResolvedValue(9), actualizarServicio: jest.fn().mockResolvedValue(1), estadoServicio: jest.fn().mockResolvedValue(1),
  listarVacunas: jest.fn().mockResolvedValue([]), crearVacuna: jest.fn().mockResolvedValue(3), actualizarVacuna: jest.fn().mockResolvedValue(1),
}));

const usuarios = require('../src/datos/repositorios/usuarioRepositorio');
const adminRepo = require('../src/datos/repositorios/administracionRepositorio');
const seguridad = require('../src/logica/seguridad/seguridadServicio');
const { ROLES } = require('../src/config/roles');
const crearApp = require('../src/app');

const CLAVE = 'Correcta123';
let hash; let app;
const tokenDe = (t) => (t.match(/name="_csrf" value="([^"]+)"/) || t.match(/TOKEN=([a-f0-9]+)/) || [])[1];

async function entrarComo(rol) {
  usuarios.buscarPorCorreo.mockResolvedValue({ idUsuario: 1, correo: 'u@c.com', nombrecompleto: 'Usuario', contrasena: hash, Estado: 1, rol });
  const agente = request.agent(app);
  const pagina = await agente.get('/iniciar-sesion');
  const r = await agente.post('/iniciar-sesion').type('form').send({ correo: 'u@c.com', contrasena: CLAVE, _csrf: tokenDe(pagina.text) });
  expect(r.status).toBe(302);
  return agente;
}

beforeAll(async () => { hash = await bcrypt.hash(CLAVE, 4); app = crearApp(); });
beforeEach(() => { seguridad.reiniciarIntentos(); jest.clearAllMocks(); });

describe('/administracion con las vistas reales', () => {
  test.each(['cuentas', 'turnos', 'servicios', 'vacunas'])('el administrador ve /administracion/%s', async (pantalla) => {
    const a = await entrarComo(ROLES.ADMINISTRADOR);
    const r = await a.get(`/administracion/${pantalla}`);
    expect(r.status).toBe(200);
    expect(r.text).toContain('SIGEVET'.length ? '<html' : '');
    expect(r.text).not.toContain('[Pendiente]');
  });

  test('el director entra al catalogo de vacunas pero no a las cuentas', async () => {
    const a = await entrarComo(ROLES.DIRECTOR);
    expect((await a.get('/administracion/vacunas')).status).toBe(200);
    expect((await a.get('/administracion/cuentas')).status).toBe(403);
  });

  test('la pantalla de ausencias y la de registro de cuentas existen como pantallas separadas', async () => {
    const a = await entrarComo(ROLES.ADMINISTRADOR);
    for (const ruta of ['ausencias', 'cuentas/nueva']) {
      const r = await a.get(`/administracion/${ruta}`);
      expect(r.status).toBe(200);
      expect(r.text).not.toContain('[Pendiente]');
    }
  });

  test('un recepcionista no entra a /administracion', async () => {
    const a = await entrarComo(ROLES.RECEPCIONISTA);
    const r = await a.get('/administracion/cuentas');
    expect([302, 403]).toContain(r.status);
    expect(r.status === 302 ? r.headers.location : '').not.toBe('/administracion/cuentas');
  });

  test('crear un servicio con categoria lo guarda y redirige', async () => {
    const a = await entrarComo(ROLES.ADMINISTRADOR);
    const pag = await a.get('/administracion/servicios');
    const r = await a.post('/administracion/servicios').type('form')
      .send({ _csrf: tokenDe(pag.text), Nombre: 'Consulta', idCategoria: '1', DuracionEstimada: '30', Descripcion: '' });
    expect(r.status).toBe(302);
    expect(adminRepo.crearServicio).toHaveBeenCalledWith(expect.objectContaining({ Nombre: 'Consulta', idCategoria: 1, DuracionEstimada: 30 }), expect.anything());
  });

  test('un servicio sin categoria se rechaza con mensaje', async () => {
    const a = await entrarComo(ROLES.ADMINISTRADOR);
    const pag = await a.get('/administracion/servicios');
    const r = await a.post('/administracion/servicios').type('form')
      .send({ _csrf: tokenDe(pag.text), Nombre: 'Consulta', idCategoria: '', DuracionEstimada: '30' });
    expect(r.status).toBe(400);
    expect(adminRepo.crearServicio).not.toHaveBeenCalled();
  });

  test('la pantalla de registro de cuentas no ofrece el rol Propietario y marca los campos solo de medico', async () => {
    const a = await entrarComo(ROLES.ADMINISTRADOR);
    const r = await a.get('/administracion/cuentas/nueva');
    expect(r.text).not.toContain('value="Propietario"');
    expect(r.text).toContain('data-solo-medico');
    expect(r.text).toContain('/js/cuentas.js');
  });

  test('el servidor rechaza crear una cuenta de Propietario desde administracion', async () => {
    const a = await entrarComo(ROLES.ADMINISTRADOR);
    const pag = await a.get('/administracion/cuentas');
    const r = await a.post('/administracion/cuentas').type('form')
      .send({ _csrf: tokenDe(pag.text), nombrecompleto: 'Dueño', correo: 'd@c.com', nombreRol: ROLES.PROPIETARIO });
    expect(r.status).toBe(400);
    expect(usuarios.crear).not.toHaveBeenCalled();
  });
});
