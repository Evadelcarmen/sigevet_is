'use strict';
// UI-04: marcar un aviso como atendido sin recargar la pagina.
document.addEventListener('DOMContentLoaded', () => {
  const csrfMeta = document.querySelector('meta[name="csrf-token"]');
  const csrfToken = csrfMeta ? csrfMeta.getAttribute('content') : '';
  const alerta = document.getElementById('alerta-buzon');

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
        if (alerta) {
          alerta.textContent = data.mensaje;
          alerta.classList.toggle('alert-success', !!data.ok);
          alerta.classList.toggle('alert-danger', !data.ok);
          alerta.classList.remove('d-none');
        }
        if (data.ok) {
          const tarjeta = document.querySelector(`[data-aviso-id="${CSS.escape(id)}"]`);
          if (tarjeta) {
            tarjeta.classList.remove('border-warning');
            tarjeta.classList.add('border-secondary', 'opacity-75');
            const insignia = tarjeta.querySelector('.estado-aviso');
            if (insignia) { insignia.textContent = 'Atendida'; insignia.className = 'estado-aviso badge bg-secondary ms-1'; }
          }
          boton.remove();
        } else {
          boton.disabled = false;
        }
      } catch (err) {
        boton.disabled = false;
        if (alerta) {
          alerta.textContent = 'No se pudo marcar el aviso. Intente de nuevo.';
          alerta.classList.replace('alert-success', 'alert-danger');
          alerta.classList.remove('d-none');
        }
      }
    });
  });
});
