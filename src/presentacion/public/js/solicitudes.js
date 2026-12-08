// Bandeja de solicitudes: el motivo escrito se envía con el formulario de "Rechazar".
document.addEventListener('DOMContentLoaded', function () {
  var inputMotivo = document.getElementById('motivoRechazo');
  document.querySelectorAll('.form-rechazo').forEach(function (form) {
    form.addEventListener('submit', function () {
      var oculto = form.querySelector('input[name="motivo"]');
      if (oculto) oculto.value = (inputMotivo && inputMotivo.value.trim()) || 'Sin motivo especificado';
    });
  });
});
