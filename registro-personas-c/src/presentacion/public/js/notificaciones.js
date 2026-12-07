'use strict';
// UI-04: marcar un aviso como atendido sin recargar la pagina.
document.addEventListener('DOMContentLoaded', () => {
  const contenedor = document.getElementById('buzon');
  const csrfMeta = document.querySelector('meta[name="csrf-token"]');
  const csrfToken = contenedor ? contenedor.dataset.csrf : (csrfMeta ? csrfMeta.getAttribute('content') : '');
  const alerta = document.getElementById('alerta-buzon');
  var temporizador;
  function mostrar(texto, ok) {
    if (!alerta) return;
    alerta.querySelector('.alerta-texto').textContent = (ok ? '' : 'Aviso: ') + texto;
    alerta.classList.toggle('success', ok);
    alerta.classList.toggle('error', !ok);
    alerta.classList.remove('d-none', 'saliendo');
    clearTimeout(temporizador);
    temporizador = setTimeout(function () { alerta.classList.add('d-none'); }, 6000);
  }

  document.querySelectorAll('.btn-marcar-atendida').forEach((boton) => {
    boton.addEventListener('click', async () => {
      const id = boton.dataset.id;
      if (!id) return;
      boton.disabled = true;
      try {
        const resp = await fetch(`/notificaciones/${encodeURIComponent(id)}/atender`, {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
          credentials: 'same-origin',
        });
        const data = await resp.json().catch(() => ({ ok: false, mensaje: 'No se pudo marcar el aviso.' }));
        mostrar(data.mensaje, !!data.ok);
        if (data.ok) {
          const fila = document.querySelector(`[data-aviso-id="${CSS.escape(id)}"]`);
          if (fila) {
            const insignia = fila.querySelector('.estado-aviso');
            if (insignia) { insignia.textContent = 'Atendida'; insignia.className = 'estado-aviso badge badge-muted'; }
            const principal = fila.querySelector('.btn-accion.principal');
            if (principal) principal.classList.remove('principal');
          }
          boton.remove();
        } else {
          boton.disabled = false;
        }
      } catch (err) {
        boton.disabled = false;
        mostrar('No se pudo marcar el aviso. Intente de nuevo.', false);
      }
    });
  });
});
