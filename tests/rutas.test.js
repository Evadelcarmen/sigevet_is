'use strict';
// Pruebas de integracion de las rutas con Supertest. Sin base de datos ni SMTP: los repositorios y el
// adaptador de correo estan simulados, y se usan vistas minimas de tests/vistas-falsas.
const path = require('path');
const request = require('supertest');
const bcrypt = require('bcryptjs');

jest.mock('../src/datos/conexion', () => ({ pool: { query: jest.fn() }, probarConexion: jest.fn() }));
jest.mock('../src/datos/repositorios/usuarioRepositorio', () => ({ buscarPorCorreo: jest.fn(), buscarPorId: jest.fn(), actualizarContrasena: jest.fn() }));
jest.mock('../src/datos/repositorios/bitacoraRepositorio', () => ({ insertar: jest.fn().mockResolvedValue(undefined), listar: jest.fn().mockResolvedValue([]), tiposDeEvento: jest.fn().mockResolvedValue([]) }));
jest.mock('../src/datos/repositorios/titularidadRepositorio', () => ({ esDuenoDePaciente: jest.fn(), esDuenoDeCita: jest.fn() }));
jest.mock('../src/datos/repositorios/reporteRepositorio', () => ({
  citasPorEstado: jest.fn().mockResolvedValue([]), consultasAtendidas: jest.fn().mockResolvedValue([]),
  serviciosRealizados: jest.fn().mockResolvedValue([]), cargaPorVeterinario: jest.fn().mockResolvedValue([]),
}));
jest.mock('../src/logica/adaptadores/correoAdaptador', () => ({ enviarCorreo: jest.fn().mockResolvedValue({}), correoConfigurado: jest.fn() }));

const { probarConexion } = require('../src/datos/conexion');
const usuarios = require('../src/datos/repositorios/usuarioRepositorio');
const bitacoraRepo = require('../src/datos/repositorios/bitacoraRepositorio');
const { enviarCorreo } = require('../src/logica/adaptadores/correoAdaptador');
const seguridad = require('../src/logica/seguridad/seguridadServicio');
const MSG = require('../src/config/mensajes');
const { ROLES } = require('../src/config/roles');
const crearApp = require('../src/app');

const CLAVE = 'Correcta123';
let hash;
let app;

const usuarioBD = (rol, extra = {}) => ({ idUsuario: 1, correo: 'u@correo.com', nombrecompleto: 'Usuario', contrasena: hash, Estado: 1, rol, ...extra });
const tokenDe = (texto) => (texto.match(/TOKEN=([a-f0-9]+)/) || [])[1];

// Abre una sesion con cookies y devuelve el agente ya autenticado.
async function iniciarSesionComo(rol) {
  usuarios.buscarPorCorreo.mockResolvedValue(usuarioBD(rol));
  const agente = request.agent(app);
  const pagina = await agente.get('/iniciar-sesion');
  const r = await agente.post('/iniciar-sesion').type('form').send({ correo: 'u@correo.com', contrasena: CLAVE, _csrf: tokenDe(pagina.text) });
  expect(r.status).toBe(302);
  return agente;
}

beforeAll(async () => {
  hash = await seguridad.cifrarContrasena(CLAVE);
  app = crearApp();
  app.set('views', path.join(__dirname, 'vistas-falsas'));
});
beforeEach(() => seguridad.reiniciarIntentos());

describe('/salud', () => {
  test('200 si hay conexion a la base', async () => {
    probarConexion.mockResolvedValue(true);
    const r = await request(app).get('/salud');
    expect(r.status).toBe(200);
    expect(r.body.estado).toBe('ok');
  });
  test('503 si la base no responde', async () => {
    probarConexion.mockResolvedValue(false);
    expect((await request(app).get('/salud')).status).toBe(503);
  });
});

describe('cabeceras de seguridad (RNF-15)', () => {
  test('helmet esta activo y no se anuncia Express', async () => {
    const r = await request(app).get('/iniciar-sesion');
    expect(r.headers['content-security-policy']).toBeDefined();
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-powered-by']).toBeUndefined();
  });
});

describe('inicio de sesion (UI-01)', () => {
  test('POST sin token CSRF es rechazado', async () => {
    const r = await request(app).post('/iniciar-sesion').type('form').send({ correo: 'u@correo.com', contrasena: CLAVE });
    expect(r.status).toBe(403);
  });

  test('credenciales correctas: redirige al panel de su rol', async () => {
    const agente = await iniciarSesionComo(ROLES.DIRECTOR);
    const panel = await agente.get('/panel');
    expect(panel.status).toBe(200);
    expect(panel.text).toContain(`PANEL ${ROLES.DIRECTOR}`);
  });

  test('contraseña incorrecta: 401 con el mensaje del documento', async () => {
    usuarios.buscarPorCorreo.mockResolvedValue(usuarioBD(ROLES.DIRECTOR));
    const agente = request.agent(app);
    const pagina = await agente.get('/iniciar-sesion');
    const r = await agente.post('/iniciar-sesion').type('form').send({ correo: 'u@correo.com', contrasena: 'mala-mala', _csrf: tokenDe(pagina.text) });
    expect(r.status).toBe(401);
    expect(r.text).toContain(MSG.LOGIN_CREDENCIALES);
  });

  test('campos vacios: 400 con el mensaje del documento', async () => {
    const agente = request.agent(app);
    const pagina = await agente.get('/iniciar-sesion');
    const r = await agente.post('/iniciar-sesion').type('form').send({ correo: '', contrasena: '', _csrf: tokenDe(pagina.text) });
    expect(r.status).toBe(400);
    expect(r.text).toContain(MSG.LOGIN_VACIO);
  });

  test('5 intentos fallidos bloquean la cuenta, incluso con la contraseña correcta (RNF-08)', async () => {
    usuarios.buscarPorCorreo.mockResolvedValue(usuarioBD(ROLES.RECEPCIONISTA));
    const agente = request.agent(app);
    const pagina = await agente.get('/iniciar-sesion');
    const _csrf = tokenDe(pagina.text);
    for (let i = 0; i < 5; i += 1) await agente.post('/iniciar-sesion').type('form').send({ correo: 'u@correo.com', contrasena: 'mala-mala', _csrf });
    const r = await agente.post('/iniciar-sesion').type('form').send({ correo: 'u@correo.com', contrasena: CLAVE, _csrf });
    expect(r.status).toBe(429);
    expect(r.text).toContain(MSG.LOGIN_BLOQUEADA);
  });

  test('cerrar sesion destruye la sesion', async () => {
    const agente = await iniciarSesionComo(ROLES.MEDICO);
    const panel = await agente.get('/panel');
    const r = await agente.post('/cerrar-sesion').type('form').send({ _csrf: tokenDe(panel.text) });
    expect(r.status).toBe(302);
    expect(r.headers.location).toContain('/iniciar-sesion');
    expect((await agente.get('/panel')).headers.location).toBe('/iniciar-sesion');
  });
});

describe('control de acceso por rol (RNF-10)', () => {
  test('/panel sin sesion redirige al login', async () => {
    const r = await request(app).get('/panel');
    expect(r.status).toBe(302);
    expect(r.headers.location).toBe('/iniciar-sesion');
  });

  test('/reportes sin sesion redirige al login', async () => {
    expect((await request(app).get('/reportes')).headers.location).toBe('/iniciar-sesion');
  });

  test('/reportes: el Administrador recibe 403 y el intento queda en la bitacora', async () => {
    const agente = await iniciarSesionComo(ROLES.ADMINISTRADOR);
    bitacoraRepo.insertar.mockClear();
    const r = await agente.get('/reportes');
    expect(r.status).toBe(403);
    expect(r.text).toContain(MSG.ACCESO_DENEGADO);
    expect(bitacoraRepo.insertar.mock.calls.map((c) => c[0].tipoEvento)).toContain('ACCESO_DENEGADO');
  });

  test('/reportes: la Recepcionista tambien recibe 403', async () => {
    const agente = await iniciarSesionComo(ROLES.RECEPCIONISTA);
    expect((await agente.get('/reportes')).status).toBe(403);
  });

  test('/reportes: el Director accede', async () => {
    const agente = await iniciarSesionComo(ROLES.DIRECTOR);
    const r = await agente.get('/reportes?inicio=2026-01-01&fin=2026-01-31');
    expect(r.status).toBe(200);
    expect(r.text).toContain('REPORTE ok');
  });

  test('/reportes: un rango invalido da 400', async () => {
    const agente = await iniciarSesionComo(ROLES.DIRECTOR);
    const r = await agente.get('/reportes?inicio=2026-12-31&fin=2026-01-01');
    expect(r.status).toBe(400);
  });

  test('/bitacora: el Propietario recibe 403', async () => {
    const agente = await iniciarSesionComo(ROLES.PROPIETARIO);
    expect((await agente.get('/bitacora')).status).toBe(403);
  });

  test('/bitacora: el Administrador accede', async () => {
    const agente = await iniciarSesionComo(ROLES.ADMINISTRADOR);
    expect((await agente.get('/bitacora')).status).not.toBe(403);
  });
});

describe('recuperacion de contraseña (UI-02)', () => {
  const pedir = async (correo) => {
    const agente = request.agent(app);
    const pagina = await agente.get('/recuperar');
    return agente.post('/recuperar').type('form').send({ correo, _csrf: tokenDe(pagina.text) });
  };

  test('mismo mensaje exista o no el correo (RNF-07)', async () => {
    usuarios.buscarPorCorreo.mockResolvedValue(null);
    const a = await pedir('nadie@correo.com');
    usuarios.buscarPorCorreo.mockResolvedValue(usuarioBD(ROLES.MEDICO));
    const b = await pedir('u@correo.com');
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.text).toContain(MSG.RECUPERACION_ENVIADA);
    expect(b.text).toContain(MSG.RECUPERACION_ENVIADA);
  });

  test('solo se envia correo si la cuenta existe y el enlace lleva el token', async () => {
    enviarCorreo.mockClear();
    usuarios.buscarPorCorreo.mockResolvedValue(null);
    await pedir('nadie@correo.com');
    expect(enviarCorreo).not.toHaveBeenCalled();

    usuarios.buscarPorCorreo.mockResolvedValue(usuarioBD(ROLES.MEDICO));
    await pedir('u@correo.com');
    expect(enviarCorreo).toHaveBeenCalledTimes(1);
    expect(enviarCorreo.mock.calls[0][0].texto).toContain('/restablecer/');
  });

  test('un enlace invalido o inventado da 400', async () => {
    const r = await request(app).get('/restablecer/token-inventado');
    expect(r.status).toBe(400);
    expect(r.text).toContain(MSG.ENLACE_INVALIDO);
  });
});

describe('rutas inexistentes', () => {
  test('404', async () => {
    expect((await request(app).get('/no-existe')).status).toBe(404);
  });
});
