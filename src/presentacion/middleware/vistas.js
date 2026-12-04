'use strict';
// Muestra una vista; si todavia no existe (el equipo de vistas aun no la crea) responde un aviso
// en lugar de un error 500, para poder probar las rutas desde el primer dia.
function renderizar(res, next, vista, datos = {}, status = 200) {
  res.status(status).render(vista, datos, (err, html) => {
    if (!err) return res.send(html);
    if (/Failed to lookup view/.test(err.message)) {
      return res.type('text').send(`[Pendiente] Falta la vista "${vista}". Datos: ${JSON.stringify(datos, null, 2)}`);
    }
    return next(err);
  });
}

function mostrarError(res, next, status, titulo, mensaje) {
  return renderizar(res, next, 'parciales/error', { titulo, mensaje }, status);
}

module.exports = { renderizar, mostrarError };
