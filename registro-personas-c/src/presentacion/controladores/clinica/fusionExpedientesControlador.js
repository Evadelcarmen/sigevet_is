
'use strict';

const fusionServicio = require('../../../logica/clinica/fusionExpedientesServicio');

// UI-15: consultar el expediente clínico de un paciente.
async function consultarExpediente(req, res, next) {
  try {
    const resultado = await fusionServicio.consultarExpediente(
      {
        idPaciente: req.params.idPaciente,
        idPropietario: req.params.idPropietario
      },
      req.session.usuario
    );

    res.set('Cache-Control', 'no-store');

    return res.status(200).json({
      ok: true,
      expediente: resultado
    });

  } catch (error) {
    if ([400, 401, 404, 409].includes(error.status)) {
      return res.status(error.status).json({
        ok: false,
        mensaje: error.message
      });
    }

    return next(error);
  }
}

module.exports = {
  consultarExpediente
};
