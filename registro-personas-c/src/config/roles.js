'use strict';
// Nombres de rol EXACTAMENTE como estan en la tabla Rol (database/seed.sql).
// Usar siempre estas constantes: escribir 'Director' o 'Administrador' a mano no coincide con la BD.
const ROLES = Object.freeze({
  DIRECTOR: 'Director de la clínica',
  MEDICO: 'Médico veterinario',
  RECEPCIONISTA: 'Recepcionista',
  ASISTENTE: 'Asistente veterinario',
  ADMINISTRADOR: 'Administrador del sistema',
  PROPIETARIO: 'Propietario',
});

// Carpeta de vistas del panel de cada rol (UI-03): vistas/panel/<slug>.ejs
const PANEL_POR_ROL = Object.freeze({
  [ROLES.DIRECTOR]: 'director',
  [ROLES.MEDICO]: 'medico',
  [ROLES.RECEPCIONISTA]: 'recepcionista',
  [ROLES.ASISTENTE]: 'asistente',
  [ROLES.ADMINISTRADOR]: 'administrador',
  [ROLES.PROPIETARIO]: 'propietario',
});

module.exports = { ROLES, PANEL_POR_ROL };
