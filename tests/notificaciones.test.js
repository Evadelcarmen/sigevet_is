'use strict';

const request = require('supertest');
const crearApp = require('../src/app');
const { ROLES } = require('../src/config/roles');
const buzonRepo = require('../src/datos/repositorios/buzonRepositorio');
const notificacionRepo = require('../src/datos/repositorios/notificacionRepositorio');
const correoAdaptador = require('../src/logica/adaptadores/correoAdaptador');
const bitacora = require('../src/logica/seguridad/bitacoraServicio');
const notificacionesServicio = require('../src/logica/notificaciones/notificacionesServicio');

jest.mock('../src/datos/repositorios/buzonRepositorio');
jest.mock('../src/datos/repositorios/notificacionRepositorio');
jest.mock('../src/logica/adaptadores/correoAdaptador');
jest.mock('../src/logica/seguridad/bitacoraServicio');

describe('Módulo de Notificaciones (UI-04 y Cola de Correos)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    bitacora.registrarSinFallar.mockResolvedValue();
  });

  test('1. Bloquea con 403 a roles no autorizados (ej. Propietario) y registra en bitácora', async () => {
    const app = crearApp();
    // Inyectamos sesión simulada antes de las rutas
    const appTest = require('express')();
    appTest.use((req, _res, next) => {
      req.session = { usuario: { idUsuario: 99, rol: ROLES.PROPIETARIO, nombrecompleto: 'Ana López' } };
      next();
    });
    appTest.use(app);

    const res = await request(appTest).get('/notificaciones');
    expect(res.status).toBe(403);
    expect(bitacora.registrarSinFallar).toHaveBeenCalledTimes(1);
  });

  test('2. Recepcionista consulta UI-04 y recibe solicitudes pendientes y eventos de cita', async () => {
    buzonRepo.listarSolicitudesCitaPendientes.mockResolvedValue([
      {
        idCita: 10,
        Fecha: '2026-12-05',
        Hora: '10:30:00',
        Motivo: 'Vacunación anual',
        mascota: 'Max',
        propietario: 'Carlos Ruiz',
      },
    ]);
    buzonRepo.listarEventosCitaRecepcion.mockResolvedValue([]);

    const avisos = await notificacionesServicio.obtenerBuzon({
      idUsuario: 2,
      rol: ROLES.RECEPCIONISTA,
      filtro: 'pendiente',
      atendidasIds: [],
    });

    expect(avisos).toHaveLength(1);
    expect(avisos[0].titulo).toContain('Max');
    expect(avisos[0].fechaHora).toBe('05/12/2026 10:30');
    expect(avisos[0].usuarioRealizo).toBe('Carlos Ruiz');
  });

  test('3. Médico veterinario recibe cambios de sus citas y enmiendas aprobadas/rechazadas', async () => {
    buzonRepo.obtenerIdVeterinarioPorUsuario.mockResolvedValue(4);
    buzonRepo.listarEventosCitaVeterinario.mockResolvedValue([]);
    buzonRepo.listarEnmiendasResueltasVeterinario.mockResolvedValue([
      {
        idEnmienda: 7,
        FechaHora: '2026-12-04 14:15:00',
        CampoCorregido: 'Diagnóstico',
        Justificacion: 'Ajuste tras laboratorio',
        Estado: 'Aprobada',
        idPaciente: 12,
        mascota: 'Luna',
        usuarioRealizo: 'Dra. Sofía Méndez',
      },
    ]);

    const avisos = await notificacionesServicio.obtenerBuzon({
      idUsuario: 5,
      rol: ROLES.MEDICO,
      filtro: 'pendiente',
      atendidasIds: [],
    });

    expect(avisos).toHaveLength(1);
    expect(avisos[0].categoria).toBe('Enmienda Aprobada');
    expect(avisos[0].urlDestino).toBe('/clinica/expedientes/12');
  });

  test('4. procesarCola envía correos pendientes y marca como ENVIADA', async () => {
    notificacionRepo.ESTADO = { PENDIENTE: 'Pendiente', ENVIADA: 'Enviado', ERROR: 'Fallido' };
    notificacionRepo.pendientesDeEnvio.mockResolvedValue([
      {
        idNotificacion: 1,
        Tipo: 'Cita confirmada',
        propietario: 'Carlos Ruiz',
        correo: 'carlos@ejemplo.com',
        mascota: 'Max',
        servicio: 'Consulta general',
        Fecha: '2026-12-05',
        Hora: '10:30:00',
        medico: 'Dr. Jorge Pérez',
      },
    ]);
    correoAdaptador.enviarCorreo.mockResolvedValue(true);
    notificacionRepo.marcar.mockResolvedValue();

    const total = await notificacionesServicio.procesarCola();
    expect(total).toBe(1);
    expect(correoAdaptador.enviarCorreo).toHaveBeenCalledTimes(1);
    expect(notificacionRepo.marcar).toHaveBeenCalledWith(1, 'Enviado');
  });
});