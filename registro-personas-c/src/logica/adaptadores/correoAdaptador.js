'use strict';
// Patron Adaptador: el resto del sistema solo conoce enviarCorreo(); si cambia el proveedor SMTP
// (Gmail, Brevo, Mailtrap...) solo cambia el .env (RNF-38).
const nodemailer = require('nodemailer');
const { correo } = require('../../config');

const transporte = correo.host
  ? nodemailer.createTransport({
      host: correo.host,
      port: correo.port,
      secure: correo.seguro,          // true = TLS directo (puerto 465)
      requireTLS: !correo.seguro,     // en 587 obliga a STARTTLS: no se envia en claro
      auth: correo.user ? { user: correo.user, pass: correo.pass } : undefined,
      connectionTimeout: 10000,       // un SMTP caido no debe dejar colgado el proceso
      greetingTimeout: 10000,
      socketTimeout: 20000,
    })
  : null;

function correoConfigurado() { return transporte !== null; }

async function enviarCorreo({ para, asunto, texto, html }) {
  if (!transporte) throw new Error('El servidor SMTP no está configurado en el .env');
  return transporte.sendMail({ from: correo.remitente, to: para, subject: asunto, text: texto, html });
}

module.exports = { enviarCorreo, correoConfigurado };
