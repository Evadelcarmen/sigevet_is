'use strict';
// Garantia clave: un aviso del buzon JAMAS puede ser tomado por la cola de correos (cron).
jest.mock('../src/datos/conexion', () => ({ pool: { query: jest.fn(), getConnection: jest.fn() } }));
const { pool } = require('../src/datos/conexion');
const buzonRepo = require('../src/datos/repositorios/buzonRepositorio');
const notifRepo = require('../src/datos/repositorios/notificacionRepositorio');

test('los estados del buzon y los de la cola de correos no comparten ningun valor', () => {
  const interno = Object.values(buzonRepo.ESTADO);
  const correo = Object.values(notifRepo.ESTADO);
  interno.forEach((e) => expect(correo.includes(e)).toBe(false));
});

test('insertar crea el aviso como Por atender', async () => {
  pool.query.mockResolvedValue([{ insertId: 5 }]);
  expect(await buzonRepo.insertar({ idPropietario: 1, idCita: 2, tipo: 'Cambio de cita' })).toBe(5);
  expect(pool.query.mock.calls[0][1].estado).toBe('Por atender');
});

test('la consulta de la cola de correos solo toma Pendiente y Error', async () => {
  pool.query.mockResolvedValue([[]]);
  await notifRepo.pendientesDeEnvio();
  expect(pool.query.mock.calls[0][1]).toEqual({ pendiente: 'Pendiente', error: 'Error' });
});

test('listar filtra por perfil y siempre limita a los estados del buzon', async () => {
  pool.query.mockResolvedValue([[]]);
  await buzonRepo.listar({ perfil: 'recepcion', idUsuario: 1 });
  expect(pool.query.mock.calls[0][0]).toContain('n.idCita IS NOT NULL');
  expect(pool.query.mock.calls[0][1].estados).toEqual(['Por atender', 'Atendida']);
  await buzonRepo.listar({ perfil: 'medico', idUsuario: 2, estado: 'Atendida' });
  expect(pool.query.mock.calls[1][0]).toContain('e0.idVeterinario');
  expect(pool.query.mock.calls[1][1].estados).toEqual(['Atendida']);
  expect(pool.query.mock.calls[1][1].idUsuario).toBe(2);
});

test('un perfil desconocido lanza error (no devuelve todo)', async () => {
  await expect(buzonRepo.listar({ perfil: 'otro', idUsuario: 1 })).rejects.toThrow();
});

test('marcarAtendida solo actua sobre avisos Por atender', async () => {
  pool.query.mockResolvedValue([{ affectedRows: 1 }]);
  expect(await buzonRepo.marcarAtendida(4)).toBe(true);
  expect(pool.query.mock.calls[0][1]).toEqual({ atendida: 'Atendida', porAtender: 'Por atender', idNotificacion: 4 });
  pool.query.mockResolvedValue([{ affectedRows: 0 }]);
  expect(await buzonRepo.marcarAtendida(4)).toBe(false);
});

describe('sincronizar', () => {
  // Conexion falsa: responde el candado y registra cada sentencia.
  function conexion({ candado = 1, fallaEn } = {}) {
    const sentencias = [];
    const cx = {
      sentencias, release: jest.fn(),
      query: jest.fn(async (sql) => {
        sentencias.push(sql);
        if (sql.includes('GET_LOCK')) return [[{ obtenido: candado }]];
        if (fallaEn && sql.includes(fallaEn)) throw new Error('fallo simulado');
        return [{ affectedRows: 1 }];
      }),
    };
    pool.getConnection.mockResolvedValue(cx);
    return cx;
  }

  test('toma el candado, ejecuta las 3 sentencias, lo suelta y devuelve la conexion', async () => {
    const cx = conexion();
    expect(await buzonRepo.sincronizar()).toBe(true);
    expect(cx.sentencias.some((q) => q.includes('GET_LOCK'))).toBe(true);
    expect(cx.sentencias.filter((q) => /INSERT INTO Notificacion/.test(q))).toHaveLength(2);
    expect(cx.sentencias.filter((q) => /UPDATE Notificacion/.test(q))).toHaveLength(1);
    expect(cx.sentencias[cx.sentencias.length - 1]).toContain('RELEASE_LOCK');
    expect(cx.release).toHaveBeenCalled();
  });

  test('si otra peticion ya esta sincronizando, no hace nada', async () => {
    const cx = conexion({ candado: 0 });
    expect(await buzonRepo.sincronizar()).toBe(false);
    expect(cx.sentencias).toHaveLength(1);
    expect(cx.release).toHaveBeenCalled();
  });

  test('aunque una sentencia falle, suelta el candado y devuelve la conexion', async () => {
    const cx = conexion({ fallaEn: 'UPDATE Notificacion' });
    await expect(buzonRepo.sincronizar()).rejects.toThrow();
    expect(cx.sentencias.some((q) => q.includes('RELEASE_LOCK'))).toBe(true);
    expect(cx.release).toHaveBeenCalled();
  });

  test('nunca duplica: cada alta revisa que el aviso no exista ya', async () => {
    const cx = conexion();
    await buzonRepo.sincronizar();
    cx.sentencias.filter((q) => /INSERT INTO Notificacion/.test(q)).forEach((q) => expect(q).toContain('NOT EXISTS'));
  });

  test('solo las solicitudes pendientes y las correcciones resueltas recientes generan avisos', async () => {
    const cx = conexion();
    await buzonRepo.sincronizar();
    const [solicitudes, , correcciones] = cx.sentencias.filter((q) => !q.includes('LOCK'));
    expect(solicitudes).toContain("c.Estado = 'Solicitada'");
    expect(correcciones).toContain("e.Estado IN ('Aprobada', 'Rechazada')");
    expect(correcciones).toContain('INTERVAL 30 DAY');
  });

  test('ninguna sentencia usa el estado Pendiente de la cola de correos', async () => {
    const cx = conexion();
    await buzonRepo.sincronizar();
    pool.query.mockResolvedValue([[]]);
    await buzonRepo.listar({ perfil: 'recepcion', idUsuario: 1 });
    [...cx.sentencias, pool.query.mock.calls[0][0]].forEach((q) => expect(q).not.toContain("'Pendiente'"));
    cx.query.mock.calls.forEach((c) => c[1] && expect(Object.values(c[1])).not.toContain('Pendiente'));
  });

  test('la solicitud pasa sola a Atendida cuando la cita ya no esta Solicitada', async () => {
    const cx = conexion();
    await buzonRepo.sincronizar();
    const actualizar = cx.sentencias.find((q) => /UPDATE Notificacion/.test(q));
    expect(actualizar).toContain("c.Estado <> 'Solicitada'");
    expect(actualizar).toContain('n.EstadoEnvio = :porAtender');
  });
});
