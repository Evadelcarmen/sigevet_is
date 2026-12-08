// Agenda diaria del asistente: al cambiar la fecha o el servicio se recarga la lista.
document.addEventListener('DOMContentLoaded', function () {
  var form = document.querySelector('form[data-autoenviar]');
  if (!form) return;
  form.querySelectorAll('input, select').forEach(function (campo) {
    campo.addEventListener('change', function () { form.submit(); });
  });
});
