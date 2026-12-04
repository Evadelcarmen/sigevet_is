'use strict';
const nodemailer = require('nodemailer');
const { correo } = require('../../config');

const transporte = correo.host
  ? nodemailer.createTransport({
      host: correo.host,
      port: correo.port,
      secure: correo.seguro,
      auth: {
        user: correo.user,
        pass: correo.pass,
      },
    })
  : null;

async function enviarCorreo({ para, asunto, texto, html }) {
  if (!transporte) {
    throw new Error('El servidor SMTP no está configurado en .env');
  }
  return transporte.sendMail({
    from: correo.remitente,
    to: para,
    subject: asunto,
    text: texto,
    html,
  });
}

module.exports = { enviarCorreo };