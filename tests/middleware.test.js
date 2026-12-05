'use strict';
// Patron Interceptor: sesion (RNF-09), rol en el servidor (RNF-10), titularidad (RNF-11).
jest.mock('../src/datos/repositorios/bitacoraRepositorio', () => ({ insertar: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../src/datos/repositorios/usuarioRepositorio', () => ({}));
jest.mock('../src/datos/repositorios/titularidadRepositorio', () => ({ esDuenoDePaciente: jest.fn(), esDuenoDeCita: jest.fn() }));
jest.mock('../src/presentacion/middleware/vistas', () => ({ renderizar: jest.fn(), mostrarError: jest.fn() }));
jest.mock('express-validator', () => ({ validationResult: jest.fn() }));

const { validationResult } = require('express-validator');
const bitacoraRepo = require('../src/datos/repositorios/bitacoraRepositorio');
const titularidad = require('../src/datos/repositorios/titularidadRepositorio');
const vistas = require('../src/presentacion/middleware/vistas');
const mw = require('../src/presentacion/middleware');
const { ROLES } = require('../src/config/roles');
const MENSAJES = require('../src/config/mensajes');

const res = () => ({ redirect: jest.fn(), locals: {} });
const conRol = (rol, extra = {}) => ({ session: { usuario: { idUsuario: 3, rol } }, method: 'GET', originalUrl: '/x', params: {}, body: {}, ...extra });

describe('requerirSesion', () => {
  test('sin sesion redirige al login', () => {
    const r = res(); const next = jest.fn();
    mw.requerirSesion({ session: {} }, r, next);
    expect(r.redirect).toHaveBeenCalledWith('/iniciar-sesion');
    expect(next).not.toHaveBeenCalled();
  });
  test('con sesion continua', () => {
    const next = jest.fn();
    mw.requerirSesion(conRol(ROLES.MEDICO), res(), next);
    expect(next).toHaveBeenCalled();
  });
});

describe('contraseña temporal pendiente (RNF-07)', () => {
  test('requerirSesion manda a /cambiar-contrasena y no deja pasar', () => {
    const r = res(); const next = jest.fn();
    mw.requerirSesion(conRol(ROLES.MEDICO, { session: { usuario: { idUsuario: 3, rol: ROLES.MEDICO }, cambioObligatorio: true } }), r, next);
    expect(r.redirect).toHaveBeenCalledWith('/cambiar-contrasena');
    expect(next).not.toHaveBeenCalled();
  });
  test('requerirRol tambien lo respeta, aunque el rol sea el correcto', async () => {
    const r = res(); const next = jest.fn();
    await mw.requerirRol(ROLES.MEDICO)(conRol(ROLES.MEDICO, { session: { usuario: { idUsuario: 3, rol: ROLES.MEDICO }, cambioObligatorio: true } }), r, next);
    expect(r.redirect).toHaveBeenCalledWith('/cambiar-contrasena');
    expect(next).not.toHaveBeenCalled();
  });
});

describe('requerirRol', () => {
  test('rechaza nombres de rol que no existen en la BD', () => {
    expect(() => mw.requerirRol('Director')).toThrow(/Rol desconocido/);
    expect(() => mw.requerirRol('Administrador')).toThrow(/Rol desconocido/);
    expect(() => mw.requerirRol(ROLES.DIRECTOR, ROLES.ADMINISTRADOR)).not.toThrow();
  });
  test('sin sesion redirige', async () => {
    const r = res();
    await mw.requerirRol(ROLES.DIRECTOR)({ session: {} }, r, jest.fn());
    expect(r.redirect).toHaveBeenCalledWith('/iniciar-sesion');
  });
  test('rol permitido pasa', async () => {
    const next = jest.fn();
    await mw.requerirRol(ROLES.DIRECTOR, ROLES.ADMINISTRADOR)(conRol(ROLES.ADMINISTRADOR), res(), next);
    expect(next).toHaveBeenCalled();
    expect(vistas.mostrarError).not.toHaveBeenCalled();
  });
  test('rol no permitido: 403 con el mensaje del documento y queda en la bitacora', async () => {
    const next = jest.fn();
    await mw.requerirRol(ROLES.DIRECTOR)(conRol(ROLES.RECEPCIONISTA), res(), next);
    expect(next).not.toHaveBeenCalled();
    expect(vistas.mostrarError.mock.calls[0][2]).toBe(403);
    expect(vistas.mostrarError.mock.calls[0][4]).toBe(MENSAJES.ACCESO_DENEGADO);
    const ev = bitacoraRepo.insertar.mock.calls[0][0];
    expect(ev.tipoEvento).toBe('ACCESO_DENEGADO');
    expect(ev.idUsuario).toBe(3);
  });
});

describe('titularidad del propietario (RNF-11)', () => {
  test('el propietario accede a su propia mascota', async () => {
    titularidad.esDuenoDePaciente.mockResolvedValue(true);
    const next = jest.fn();
    await mw.requerirDuenoPaciente('idPaciente')(conRol(ROLES.PROPIETARIO, { params: { idPaciente: '12' } }), res(), next);
    expect(next).toHaveBeenCalledWith();
    expect(titularidad.esDuenoDePaciente).toHaveBeenCalledWith(3, 12);
  });
  test('la mascota de otro propietario: 403 y bitacora', async () => {
    titularidad.esDuenoDePaciente.mockResolvedValue(false);
    const next = jest.fn();
    await mw.requerirDuenoPaciente('idPaciente')(conRol(ROLES.PROPIETARIO, { params: { idPaciente: '99' } }), res(), next);
    expect(next).not.toHaveBeenCalled();
    expect(vistas.mostrarError.mock.calls[0][2]).toBe(403);
    expect(bitacoraRepo.insertar).toHaveBeenCalled();
  });
  test('la cita de otro propietario tambien se bloquea', async () => {
    titularidad.esDuenoDeCita.mockResolvedValue(false);
    const next = jest.fn();
    await mw.requerirDuenoCita('idCita')(conRol(ROLES.PROPIETARIO, { params: { idCita: '5' } }), res(), next);
    expect(next).not.toHaveBeenCalled();
    expect(vistas.mostrarError.mock.calls[0][2]).toBe(403);
  });
  test('un id invalido se trata como ajeno, sin consultar la base', async () => {
    const next = jest.fn();
    for (const id of ['abc', '-1', '0', '1.5', '']) {
      await mw.requerirDuenoPaciente('idPaciente')(conRol(ROLES.PROPIETARIO, { params: { idPaciente: id } }), res(), next);
    }
    expect(next).not.toHaveBeenCalled();
    expect(titularidad.esDuenoDePaciente).not.toHaveBeenCalled();
  });
  test('el personal interno pasa sin esta revision', async () => {
    const next = jest.fn();
    await mw.requerirDuenoPaciente('idPaciente')(conRol(ROLES.MEDICO, { params: { idPaciente: '99' } }), res(), next);
    expect(next).toHaveBeenCalledWith();
    expect(titularidad.esDuenoDePaciente).not.toHaveBeenCalled();
  });
  test('si la base falla, pasa el error al manejador (no deja pasar)', async () => {
    titularidad.esDuenoDePaciente.mockRejectedValue(new Error('BD caida'));
    const next = jest.fn();
    await mw.requerirDuenoPaciente('idPaciente')(conRol(ROLES.PROPIETARIO, { params: { idPaciente: '1' } }), res(), next);
    expect(next.mock.calls[0][0].message).toBe('BD caida');
  });
});

describe('validarCampos', () => {
  test('sin errores continua', () => {
    validationResult.mockReturnValue({ isEmpty: () => true });
    const next = jest.fn();
    mw.validarCampos('x')({ body: {} }, res(), next);
    expect(next).toHaveBeenCalled();
  });
  test('con errores devuelve 400 y NO reenvia contraseñas ni el token', () => {
    validationResult.mockReturnValue({ isEmpty: () => false, array: () => [{ msg: 'error' }] });
    const next = jest.fn();
    mw.validarCampos('seguridad/login')({ body: { correo: 'a@b.com', contrasena: 'secreta', nuevaContrasena: 'x', _csrf: 't' } }, res(), next);
    const [, , vista, datos, status] = vistas.renderizar.mock.calls[0];
    expect(vista).toBe('seguridad/login');
    expect(status).toBe(400);
    expect(datos.datos).toEqual({ correo: 'a@b.com' });
    expect(next).not.toHaveBeenCalled();
  });
});
