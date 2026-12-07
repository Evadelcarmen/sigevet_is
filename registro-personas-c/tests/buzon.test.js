'use strict';
// UI-04 Buzon de notificaciones: reglas del servicio.
jest.mock('../src/datos/repositorios/buzonRepositorio', () => ({
  ESTADO: { POR_ATENDER: 'Por atender', ATENDIDA: 'Atendida' },
  insertar: jest.fn().mockResolvedValue(77), sincronizar: jest.fn().mockResolvedValue(true),
  listar: jest.fn().mockResolvedValue([]), marcarAtendida: jest.fn().mockResolvedValue(true),
}));
jest.mock('../src/datos/repositorios/bitacoraRepositorio', () => ({ insertar: jest.fn().mockResolvedValue(undefined), ultimoEventoDe: jest.fn() }));

const repo = require('../src/datos/repositorios/buzonRepositorio');
const bitacoraRepo = require('../src/datos/repositorios/bitacoraRepositorio');
const buzon = require('../src/logica/notificaciones/buzonServicio');
const { ROLES } = require('../src/config/roles');

describe('avisarCita', () => {
  const datos = { tipo: buzon.TIPO.CANCELACION, idCita: 5, idPropietario: 3, idUsuario: 9, detalle: 'Cita cancelada: no puede asistir' };

  test('registra en la bitacora con la marca [idCita=N] y crea el aviso', async () => {
    const id = await buzon.avisarCita(datos, { cx: true });
    expect(id).toBe(77);
    expect(bitacoraRepo.insertar.mock.calls[0][0]).toEqual({
      idUsuario: 9, tipoEvento: 'Cancelación de cita', entidadAfectada: 'Cita',
      descripcion: 'Cita cancelada: no puede asistir [idCita=5]',
    });
    expect(repo.insertar.mock.calls[0][0]).toEqual({ idPropietario: 3, idCita: 5, tipo: 'Cancelación de cita' });
  });
  test('usa la misma conexion (transaccion) en la bitacora y en el aviso', async () => {
    const cx = { cx: true };
    await buzon.avisarCita(datos, cx);
    expect(bitacoraRepo.insertar.mock.calls[0][1]).toBe(cx);
    expect(repo.insertar.mock.calls[0][1]).toBe(cx);
  });
  test('rechaza tipos que no son de cita y datos incompletos, sin escribir nada', async () => {
    await expect(buzon.avisarCita({ ...datos, tipo: 'Otra cosa' })).rejects.toThrow();
    await expect(buzon.avisarCita({ ...datos, tipo: buzon.TIPO.CORRECCION_APROBADA })).rejects.toThrow();
    await expect(buzon.avisarCita({ ...datos, detalle: '' })).rejects.toThrow();
    await expect(buzon.avisarCita({ ...datos, idUsuario: undefined })).rejects.toThrow();
    expect(bitacoraRepo.insertar).not.toHaveBeenCalled();
    expect(repo.insertar).not.toHaveBeenCalled();
  });
});

describe('listar', () => {
  test('Recepcionista y Medico tienen su propio perfil; los demas roles no tienen buzon', async () => {
    await buzon.listar({ rol: ROLES.RECEPCIONISTA, idUsuario: 1 });
    await buzon.listar({ rol: ROLES.MEDICO, idUsuario: 2 });
    expect(repo.listar.mock.calls[0][0].perfil).toBe('recepcion');
    expect(repo.listar.mock.calls[1][0].perfil).toBe('medico');
    for (const rol of [ROLES.PROPIETARIO, ROLES.ASISTENTE, ROLES.DIRECTOR, ROLES.ADMINISTRADOR]) {
      try { await buzon.listar({ rol, idUsuario: 1 }); } catch (e) { expect(e.status).toBe(403); continue; }
      throw new Error(`debia negar a ${rol}`);
    }
  });
  test('muestra los estados con las palabras del documento: Pendiente y Atendida', async () => {
    repo.listar.mockResolvedValue([{ idNotificacion: 1, estadoInterno: 'Por atender' }, { idNotificacion: 2, estadoInterno: 'Atendida' }]);
    const r = await buzon.listar({ rol: ROLES.RECEPCIONISTA, idUsuario: 1 });
    expect(r.map((a) => a.estado)).toEqual(['Pendiente', 'Atendida']);
    expect(r.map((a) => a.atendible)).toEqual([true, false]);
    expect(r[0].estadoInterno).toBeUndefined();
  });
  test('antes de listar sincroniza el buzon', async () => {
    await buzon.listar({ rol: ROLES.RECEPCIONISTA, idUsuario: 1 });
    expect(repo.sincronizar).toHaveBeenCalled();
  });
  test('si la sincronizacion falla, igual muestra lo guardado', async () => {
    repo.sincronizar.mockRejectedValue(new Error('BD lenta'));
    repo.listar.mockResolvedValue([{ idNotificacion: 1, estadoInterno: 'Por atender' }]);
    const r = await buzon.listar({ rol: ROLES.RECEPCIONISTA, idUsuario: 1 });
    expect(r).toHaveLength(1);
    repo.sincronizar.mockResolvedValue(true);
  });
  test('no sincroniza si el rol no tiene buzon', async () => {
    try { await buzon.listar({ rol: ROLES.PROPIETARIO, idUsuario: 1 }); } catch (e) { expect(repo.sincronizar).not.toHaveBeenCalled(); return; }
    throw new Error('debia fallar');
  });
  test('el filtro Pendiente se traduce al estado interno', async () => {
    await buzon.listar({ rol: ROLES.RECEPCIONISTA, idUsuario: 1, estado: 'Pendiente' });
    expect(repo.listar.mock.calls[0][0].estado).toBe('Por atender');
  });
  test('un estado inventado da 400', async () => {
    try { await buzon.listar({ rol: ROLES.RECEPCIONISTA, idUsuario: 1, estado: 'Hackeado' }); } catch (e) { expect(e.status).toBe(400); return; }
    throw new Error('debia fallar');
  });
});

describe('presentacion de los avisos', () => {
  const base = { idNotificacion: 3, estadoInterno: 'Por atender', FechaHoraEmision: '2026-12-04 14:15:00', propietario: 'Carlos Ruiz', mascota: 'Max' };

  test('solicitud: titulo, fecha de la cita, motivo y a quien se atribuye', async () => {
    repo.listar.mockResolvedValue([{ ...base, Tipo: 'Solicitud de cita', Fecha: '2026-12-05', Hora: '10:30:00', realizadoPor: 'Carlos Ruiz', detalle: 'Motivo: Vacunación anual' }]);
    const [a] = await buzon.listar({ rol: ROLES.RECEPCIONISTA, idUsuario: 1 });
    expect(a.titulo).toBe('Nueva solicitud para Max');
    expect(a.fechaHora).toBe('04/12/2026 14:15');
    expect(a.fechaCita).toBe('05/12/2026 10:30');
    expect(a.realizadoPor).toBe('Carlos Ruiz');
    expect(a.urlDestino).toBe('/citas/solicitudes');
  });
  test('correccion: lleva al expediente del paciente', async () => {
    repo.listar.mockResolvedValue([{ ...base, Tipo: 'Corrección aprobada', idPaciente: 12, mascota: 'Luna', realizadoPor: 'Dra. Méndez', detalle: 'Campo: Diagnóstico' }]);
    const [a] = await buzon.listar({ rol: ROLES.MEDICO, idUsuario: 5 });
    expect(a.titulo).toBe('Corrección aprobada (Luna)');
    expect(a.urlDestino).toBe('/clinica/expedientes/12');
    expect(a.atendible).toBe(true);
  });
  test('cambio de cita: va a la agenda segun el perfil', async () => {
    repo.listar.mockResolvedValue([{ ...base, Tipo: 'Cambio de cita', realizadoPor: null, detalle: null }]);
    expect((await buzon.listar({ rol: ROLES.RECEPCIONISTA, idUsuario: 1 }))[0].urlDestino).toBe('/citas/agenda');
    expect((await buzon.listar({ rol: ROLES.MEDICO, idUsuario: 5 }))[0].urlDestino).toBe('/clinica/agenda');
  });
  test('si no se sabe quien lo hizo, lo dice en lugar de dejar el campo vacio', async () => {
    repo.listar.mockResolvedValue([{ ...base, Tipo: 'Cambio de cita', realizadoPor: null }]);
    expect((await buzon.listar({ rol: ROLES.RECEPCIONISTA, idUsuario: 1 }))[0].realizadoPor).toBe('No disponible');
  });
});

describe('marcarAtendida', () => {
  test('marca un aviso que la persona puede ver', async () => {
    repo.listar.mockResolvedValue([{ idNotificacion: 4 }]);
    await buzon.marcarAtendida({ rol: ROLES.MEDICO, idUsuario: 2, idNotificacion: '4' });
    expect(repo.marcarAtendida).toHaveBeenCalledWith(4);
  });
  test('un aviso que no es suyo da 403 y no se modifica', async () => {
    repo.listar.mockResolvedValue([]);
    try { await buzon.marcarAtendida({ rol: ROLES.MEDICO, idUsuario: 2, idNotificacion: 4 }); } catch (e) { expect(e.status).toBe(403); expect(repo.marcarAtendida).not.toHaveBeenCalled(); return; }
    throw new Error('debia fallar');
  });
  test('un id invalido da 400 sin consultar', async () => {
    for (const id of ['abc', '0', '-3', '1.5', undefined]) {
      try { await buzon.marcarAtendida({ rol: ROLES.MEDICO, idUsuario: 2, idNotificacion: id }); } catch (e) { expect(e.status).toBe(400); continue; }
      throw new Error(`debia fallar con ${id}`);
    }
    expect(repo.listar).not.toHaveBeenCalled();
  });
});
