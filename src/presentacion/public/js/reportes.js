// Reportes administrativos: cada botón muestra solo la información que le corresponde.
document.addEventListener('DOMContentLoaded', function () {
  var botones = document.querySelectorAll('[data-vista]');
  var bloques = document.querySelectorAll('[data-vistas]');
  var form = document.querySelector('form[data-form-reporte]');
  if (!botones.length) return;

  var validas = Array.prototype.map.call(botones, function (b) { return b.dataset.vista; });
  var actual = new URLSearchParams(location.search).get('vista');
  if (validas.indexOf(actual) === -1) actual = 'consultas';

  var oculto = null;
  function mostrar(vista) {
    actual = vista;
    botones.forEach(function (b) {
      var activo = b.dataset.vista === vista;
      b.classList.toggle('activo', activo);
      b.setAttribute('aria-pressed', activo ? 'true' : 'false');
    });
    bloques.forEach(function (el) {
      el.hidden = el.dataset.vistas.split(' ').indexOf(vista) === -1;
    });
    try {
      var url = new URL(location.href);
      url.searchParams.set('vista', vista);
      history.replaceState(null, '', url);
    } catch (e) { /* sin historial */ }
  }

  botones.forEach(function (b) {
    b.addEventListener('click', function () { mostrar(b.dataset.vista); });
  });

  // Al generar el reporte se conserva la vista elegida.
  if (form) {
    form.addEventListener('submit', function () {
      if (!oculto) {
        oculto = document.createElement('input');
        oculto.type = 'hidden';
        oculto.name = 'vista';
        form.appendChild(oculto);
      }
      oculto.value = actual;
    });
  }

  mostrar(actual);
});
