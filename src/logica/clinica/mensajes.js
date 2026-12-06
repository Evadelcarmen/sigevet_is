'use strict';
// Textos del documento de interfaces (UI-17 a UI-22 y UI-25).
module.exports = Object.freeze({
  SIN_ESPERA: 'No hay pacientes en espera en este momento.',
  NUEVO_EN_ESPERA: 'Nuevo paciente en sala de espera.',
  SIN_ALERGIAS: 'Sin alergias registradas.',
  SIN_TRATAMIENTOS: 'Sin tratamientos activos registrados.',
  SIN_CONSULTAS: 'El paciente no cuenta con consultas previas registradas.',
  CONSULTA_OK: "Consulta médica registrada y cita marcada como 'Finalizada'.",
  CONSULTA_INCOMPLETA: 'Complete los campos clínicos obligatorios (diagnóstico y tratamiento) antes de guardar.',
  ENMIENDA_DIRECTA: 'Nota aclaratoria registrada; el registro original se conserva intacto.',
  ENMIENDA_SOLICITUD: 'La nota supera las 24 horas; se envió la solicitud de autorización a Dirección.',
  SIN_MOTIVO: 'Debe especificar el motivo de la corrección.',
  VACUNA_OK: 'Vacunación registrada y cartilla actualizada.',
  VACUNA_INCOMPLETA: 'Seleccione la vacuna y la fecha de aplicación.',
  APROBADA: 'Solicitud de corrección clínica aprobada.',
  RECHAZADA: 'Solicitud de corrección clínica rechazada.',
  SIN_SOLICITUDES: 'No hay solicitudes de corrección pendientes de revisión.',
  // Mensajes que el documento no define (agregarlos al documento de interfaces):
  CONSULTA_URGENCIA_OK: 'Consulta médica de urgencia registrada.',
});
