'use strict';
// Mensajes de seguridad tal como aparecen en el documento de interfaces (UI-01, UI-02, UI-03).
module.exports = Object.freeze({
  LOGIN_VACIO: 'Por favor, ingrese su correo electrónico y contraseña.',
  LOGIN_CORREO_INVALIDO: 'El formato del correo electrónico no es válido.',
  LOGIN_CREDENCIALES: 'Credenciales incorrectas. Verifique su correo o contraseña.',
  LOGIN_INACTIVA: 'Acceso denegado: su cuenta se encuentra inactiva. Contacte al administrador.',
  LOGIN_BLOQUEADA: 'Cuenta bloqueada temporalmente por intentos fallidos. Intente más tarde.',
  SESION_CERRADA: 'Sesión cerrada correctamente.',
  ACCESO_DENEGADO: 'Acceso denegado: no tiene permisos para acceder a esta sección.',
  RECUPERACION_ENVIADA: 'Si el correo está registrado, recibirá un enlace de recuperación.',
  ENLACE_INVALIDO: 'El enlace de recuperación expiró o no es válido. Solicite uno nuevo.',
  CONTRASENAS_DISTINTAS: 'Las contraseñas no coinciden.',
  CONTRASENA_ACTUALIZADA: 'Su contraseña ha sido actualizada correctamente.',
  // RNF-07 pide minimo 8 caracteres; este mensaje no esta en el documento: agregarlo a UI-02.
  // Mensaje nuevo (cambio obligatorio y voluntario de contraseña): agregarlo a UI-02.
  CONTRASENA_IGUAL: 'La nueva contraseña debe ser diferente de la actual.',
  CONTRASENA_CORTA: 'La contraseña debe tener al menos 8 caracteres.',
});
