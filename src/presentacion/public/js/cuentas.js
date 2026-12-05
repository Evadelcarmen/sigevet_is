'use strict';
// Pantalla Cuentas: cédula y teléfono solo se muestran (y se exigen) cuando el rol es Médico veterinario.
// Va en un archivo aparte porque la política de seguridad (CSP) no permite scripts en línea.
(function () {
  var rol = document.getElementById('nombreRol');
  if (!rol) return;
  var campos = document.querySelectorAll('[data-solo-medico]');
  function actualizar() {
    var esMedico = rol.value === 'Médico veterinario';
    campos.forEach(function (campo) {
      campo.style.display = esMedico ? '' : 'none';
      var input = campo.querySelector('input');
      if (!input) return;
      input.disabled = !esMedico;               // un campo desactivado no se envía
      if (input.name === 'cedula') input.required = esMedico;
      if (!esMedico) input.value = '';
    });
  }
  rol.addEventListener('change', actualizar);
  actualizar();
})();
