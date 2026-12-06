'use strict';
// Evita el doble envio de formularios.
document.querySelectorAll('form[data-envio-unico]').forEach((f) => {
  f.addEventListener('submit', () => { f.querySelectorAll('button').forEach((b) => { b.disabled = true; }); });
});

// UI-21: si la nota supera las 24 horas, se valida el formulario y se pide confirmar el envio a Direccion.
document.querySelectorAll('[data-confirmar-envio]').forEach((b) => {
  b.addEventListener('click', () => {
    const form = document.getElementById(b.dataset.form);
    const dlg = document.getElementById(b.dataset.confirmarEnvio);
    if (form && dlg && form.reportValidity()) dlg.showModal();
  });
});

// UI-17: la agenda se revisa cada 3 segundos (el cambio debe verse en menos de 5).
const agenda = document.getElementById('agenda');
if (agenda) {
  const antes = agenda.dataset.espera ? agenda.dataset.espera.split(',').map(Number) : [];
  try {
    if (sessionStorage.getItem('clinicaNuevo')) {
      sessionStorage.removeItem('clinicaNuevo');
      document.getElementById('nuevo-paciente').classList.remove('d-none');
    }
  } catch (_) { /* sin almacenamiento no se muestra el aviso tras recargar */ }
  const revisar = async () => {
    try {
      const r = await fetch(`/clinica/agenda/datos?fecha=${encodeURIComponent(agenda.dataset.fecha)}`, { headers: { Accept: 'application/json' } });
      if (r.ok && !r.redirected) {
        const d = await r.json();
        const llego = d.enEspera.some((id) => !antes.includes(id));
        if (llego || d.firma !== agenda.dataset.firma || d.enEspera.length !== antes.length) {
          try { if (llego) sessionStorage.setItem('clinicaNuevo', '1'); } catch (_) { /* opcional */ }
          window.location.reload();
          return;
        }
      }
    } catch (_) { /* se reintenta */ }
    setTimeout(revisar, 3000);
  };
  setTimeout(revisar, 3000);
}
