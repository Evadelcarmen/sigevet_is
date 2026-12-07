'use strict';
// Comportamiento común de la interfaz. Va en archivo aparte porque la política de seguridad (CSP)
// no permite scripts en línea.
(function () {
  // Menú lateral desplegable en pantallas pequeñas (botón ☰ del encabezado): se abre sobre el contenido.
  var boton = document.querySelector('[data-menu-toggle]');
  var menu = document.querySelector('.sidebar');
  if (boton && menu) {
    var velo = document.createElement('div');
    velo.className = 'sidebar-overlay';
    velo.hidden = true;
    document.body.appendChild(velo);
    var cerrarMenu = function () { menu.classList.remove('abierta'); velo.hidden = true; if (boton) boton.setAttribute('aria-expanded', 'false'); };
    var layout = document.querySelector('.app-layout');
    var avisarEstado = function (abierto) { boton.setAttribute('aria-expanded', abierto ? 'true' : 'false'); };
    // El estado del menú en pantalla grande se recuerda al cambiar de página.
    var CLAVE = 'sigevetMenuOculto';
    var guardar = function (oculto) { try { localStorage.setItem(CLAVE, oculto ? '1' : '0'); } catch (_) { /* sin almacenamiento */ } };
    try {
      if (window.innerWidth > 768 && localStorage.getItem(CLAVE) === '1') { layout.classList.add('menu-oculto'); avisarEstado(false); }
    } catch (_) { /* sin almacenamiento */ }
    boton.addEventListener('click', function () {
      if (window.innerWidth > 768) {
        // Pantalla grande: oculta o muestra la barra lateral y el contenido ocupa todo el ancho.
        var oculto = layout.classList.toggle('menu-oculto');
        avisarEstado(!oculto);
        guardar(oculto);
        return;
      }
      // Pantalla pequeña: la barra se abre encima del contenido.
      var abre = !menu.classList.contains('abierta');
      menu.classList.toggle('abierta', abre);
      velo.hidden = !abre;
      avisarEstado(abre);
    });
    velo.addEventListener('click', cerrarMenu);
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') cerrarMenu(); });
    window.addEventListener('resize', function () { if (window.innerWidth > 768) cerrarMenu(); });
  }

  // Menú lateral: resalta la opción de la página actual (la ruta más específica que coincida).
  (function () {
    var enlaces = Array.prototype.slice.call(document.querySelectorAll('.sidebar-nav a'));
    var ruta = window.location.pathname.replace(/\/+$/, '') || '/';
    var mejor = null; var largo = -1;
    enlaces.forEach(function (a) {
      var destino = (a.getAttribute('href') || '').replace(/\/+$/, '') || '/';
      if ((ruta === destino || (destino !== '/' && ruta.indexOf(destino + '/') === 0)) && destino.length > largo) { mejor = a; largo = destino.length; }
    });
    if (!mejor) return;
    enlaces.forEach(function (a) { a.classList.toggle('activo', a === mejor); });
  })();

  // Avisos: desaparecen solos a los 6 segundos (10 si muestran una contraseña temporal).
  Array.prototype.forEach.call(document.querySelectorAll('.alert-banner'), function (aviso) {
    if (aviso.classList.contains('d-none')) return;
    var espera = /temporal/i.test(aviso.textContent) ? 10000 : 6000;
    setTimeout(function () {
      aviso.style.transition = 'opacity .4s'; aviso.style.opacity = '0';
      setTimeout(function () { aviso.remove(); }, 450);
    }, espera);
  });

  // Ventanas modales: <button data-abrir-modal="idDelDialog" [data-llenar='{"Campo":"valor"}'] [data-titulo="..."]>
  // Si trae data-llenar, rellena los campos del formulario del modal (para "Editar").
  document.addEventListener('click', function (ev) {
    var abrir = ev.target.closest('[data-abrir-modal]');
    if (abrir) {
      var dlg = document.getElementById(abrir.getAttribute('data-abrir-modal'));
      if (!dlg || typeof dlg.showModal !== 'function') return;
      var form = dlg.querySelector('form');
      if (form) {
        form.reset();
        Array.prototype.forEach.call(form.querySelectorAll('input[type="hidden"]'), function (h) {
          if (h.name !== '_csrf') h.value = '';
        });
        var datos = {};
        try { datos = JSON.parse(abrir.getAttribute('data-llenar') || '{}'); } catch (_) { datos = {}; }
        Object.keys(datos).forEach(function (k) {
          var campo = form.elements[k];
          if (campo) campo.value = datos[k] === null ? '' : datos[k];
        });
      }
      var titulo = dlg.querySelector('[data-titulo-modal]');
      if (titulo && abrir.getAttribute('data-titulo')) titulo.textContent = abrir.getAttribute('data-titulo');
      dlg.showModal();
      return;
    }
    var cerrar = ev.target.closest('[data-cerrar-modal]');
    if (cerrar) { var d = cerrar.closest('dialog'); if (d) d.close(); }
  });
  // Un dialog que se abre solo (porque hubo error de validación) también se puede cerrar.
  document.querySelectorAll('dialog[data-abierto]').forEach(function (d) {
    if (typeof d.showModal === 'function') d.showModal();
  });

  // Buscador de tablas: <input data-filtrar-tabla="idDeLaTabla">
  document.querySelectorAll('[data-filtrar-tabla]').forEach(function (entrada) {
    var tabla = document.getElementById(entrada.getAttribute('data-filtrar-tabla'));
    if (!tabla) return;
    entrada.addEventListener('input', function () {
      var q = entrada.value.trim().toLowerCase();
      tabla.querySelectorAll('tbody tr[data-buscar]').forEach(function (fila) {
        fila.style.display = fila.getAttribute('data-buscar').indexOf(q) === -1 ? 'none' : '';
      });
    });
  });

  // Interruptor "Trabaja": habilita o no las horas de esa fila (UI-30).
  document.querySelectorAll('[data-trabaja]').forEach(function (chk) {
    var fila = chk.closest('tr');
    function actualizar() {
      fila.querySelectorAll('input[type="time"], button[type="submit"]').forEach(function (t) { t.disabled = !chk.checked; });
    }
    chk.addEventListener('change', actualizar);
    actualizar();
  });
})();

// Selector que envía su formulario al cambiar (p. ej. elegir veterinario): <select data-autoenviar>
document.querySelectorAll('[data-autoenviar]').forEach(function (sel) {
  sel.addEventListener('change', function () { if (sel.form) sel.form.submit(); });
});
