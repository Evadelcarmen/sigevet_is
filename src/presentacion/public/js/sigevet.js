
'use strict';

(function () {
  // Menú lateral.
  var boton = document.querySelector('[data-menu-toggle]');
  var menu = document.querySelector('.sidebar');

  if (boton && menu) {
    var velo = document.createElement('div');
    velo.className = 'sidebar-overlay';
    velo.hidden = true;
    document.body.appendChild(velo);

    var layout = document.querySelector('.app-layout');

    var cerrarMenu = function () {
      menu.classList.remove('abierta');
      velo.hidden = true;
      boton.setAttribute('aria-expanded', 'false');
    };

    var avisarEstado = function (abierto) {
      boton.setAttribute('aria-expanded', abierto ? 'true' : 'false');
    };

    var CLAVE = 'sigevetMenuOculto';

    var guardar = function (oculto) {
      try {
        localStorage.setItem(CLAVE, oculto ? '1' : '0');
      } catch (_) {}
    };

    try {
      if (window.innerWidth > 768 && localStorage.getItem(CLAVE) === '1') {
        layout.classList.add('menu-oculto');
        avisarEstado(false);
      }
    } catch (_) {}

    boton.addEventListener('click', function () {
      if (window.innerWidth > 768) {
        var oculto = layout.classList.toggle('menu-oculto');
        avisarEstado(!oculto);
        guardar(oculto);
        return;
      }

      var abre = !menu.classList.contains('abierta');
      menu.classList.toggle('abierta', abre);
      velo.hidden = !abre;
      avisarEstado(abre);
    });

    velo.addEventListener('click', cerrarMenu);

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') cerrarMenu();
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth > 768) cerrarMenu();
    });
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

  // Avisos.
  Array.prototype.forEach.call(
    document.querySelectorAll('.alert-banner'),
    function (aviso) {
      if (aviso.classList.contains('d-none')) return;

      var espera = /temporal/i.test(aviso.textContent) ? 10000 : 6000;

      setTimeout(function () {
        aviso.style.transition = 'opacity .4s';
        aviso.style.opacity = '0';

        setTimeout(function () {
          aviso.remove();
        }, 450);
      }, espera);
    }
  );

  // Ventanas modales.
  document.addEventListener('click', function (ev) {
    var abrir = ev.target.closest('[data-abrir-modal]');

    if (abrir) {
      var dlg = document.getElementById(
        abrir.getAttribute('data-abrir-modal')
      );

      if (!dlg || typeof dlg.showModal !== 'function') return;

      var form = dlg.querySelector('form');

      if (form) {
        form.reset();

        Array.prototype.forEach.call(
          form.querySelectorAll('input[type="hidden"]'),
          function (h) {
            if (h.name !== '_csrf') h.value = '';
          }
        );

        var datos = {};

        try {
          datos = JSON.parse(abrir.getAttribute('data-llenar') || '{}');
        } catch (_) {
          datos = {};
        }

        Object.keys(datos).forEach(function (k) {
          var campo = form.elements[k];
          if (campo) campo.value = datos[k] === null ? '' : datos[k];
        });
      }

      var titulo = dlg.querySelector('[data-titulo-modal]');

      if (titulo && abrir.getAttribute('data-titulo')) {
        titulo.textContent = abrir.getAttribute('data-titulo');
      }

      dlg.showModal();
      return;
    }

    var cerrar = ev.target.closest('[data-cerrar-modal]');

    if (cerrar) {
      var d = cerrar.closest('dialog');
      if (d) d.close();
    }
  });

  // Diálogos abiertos por errores de validación.
  document.querySelectorAll('dialog[data-abierto]').forEach(function (d) {
    if (typeof d.showModal === 'function') d.showModal();
  });

  // Buscador de tablas.
  document.querySelectorAll('[data-filtrar-tabla]').forEach(function (entrada) {
    var tabla = document.getElementById(
      entrada.getAttribute('data-filtrar-tabla')
    );

    if (!tabla) return;

    entrada.addEventListener('input', function () {
      var q = entrada.value.trim().toLowerCase();

      tabla.querySelectorAll('tbody tr[data-buscar]').forEach(function (fila) {
        fila.style.display =
          fila.getAttribute('data-buscar').indexOf(q) === -1 ? 'none' : '';
      });
    });
  });

  // Interruptor "Trabaja".
  document.querySelectorAll('[data-trabaja]').forEach(function (chk) {
    var fila = chk.closest('tr');

    function actualizar() {
      fila.querySelectorAll('input[type="time"], button[type="submit"]')
        .forEach(function (t) {
          t.disabled = !chk.checked;
        });
    }

    chk.addEventListener('change', actualizar);
    actualizar();
  });

  // Edición de datos de contacto.
  document.addEventListener('click', function (ev) {
    var boton = ev.target.closest('[data-editar]');

    if (!boton) return;

    var idCampo = boton.getAttribute('data-editar');
    var campo = document.getElementById(idCampo);

    if (!campo) return;

    campo.readOnly = !campo.readOnly;

    if (!campo.readOnly) {
      boton.textContent = '✓';
      boton.setAttribute('aria-label', 'Bloquear edición');

      campo.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });

      campo.focus();

      if (typeof campo.setSelectionRange === 'function') {
        var posicion = campo.value.length;
        campo.setSelectionRange(posicion, posicion);
      }
    } else {
      boton.textContent = '✎';
      boton.setAttribute('aria-label', 'Editar campo');
    }
  });
})();

// Selector que envía su formulario al cambiar.
document.querySelectorAll('[data-autoenviar]').forEach(function (sel) {
  sel.addEventListener('change', function () {
    if (sel.form) sel.form.submit();
  });
});


'use strict';

// Consulta y selección de horarios disponibles para solicitar citas.
(function () {
  var formulario = document.querySelector('[data-formulario-cita]');

  if (!formulario) return;

  var fecha = formulario.querySelector('[name="fecha"]');
  var servicio = formulario.querySelector('[name="idServicio"]');
  var veterinario = formulario.querySelector('[name="idVeterinario"]');
  var hora = formulario.querySelector('[name="hora"]');
  var contenedor = formulario.querySelector('[data-horas-disponibles]');
  var mensaje = formulario.querySelector('[data-mensaje-horarios]');
  var duracion = formulario.querySelector('[data-duracion-cita]');
  var selectHora = formulario.querySelector('[data-hora-select]');

  if (!fecha || !servicio || !veterinario || !hora || !contenedor) {
    return;
  }

  var solicitudActual = 0;

  function mostrarMensaje(texto) {
    if (mensaje) {
      mensaje.textContent = texto || '';
    }
  }

  function limpiarHorarios() {
    contenedor.replaceChildren();
    hora.value = '';

    if (selectHora) {
      selectHora.innerHTML = '<option value="">Selecciona una hora</option>';
    }

    if (duracion) {
      duracion.textContent = '';
    }
  }

  function seleccionarHorario(boton, horario) {
    contenedor.querySelectorAll('button').forEach(function (elemento) {
      elemento.classList.remove('seleccionada');
      elemento.setAttribute('aria-pressed', 'false');
    });

    boton.classList.add('seleccionada');
    boton.setAttribute('aria-pressed', 'true');

    hora.value = horario.hora;

    if (duracion) {
      duracion.textContent =
        'El bloque se calcula según la duración del servicio: ' +
        horario.hora + ' - ' + horario.horaFin + '.';
    }

    mostrarMensaje('');
  }

  async function consultarHorarios() {
    var numeroSolicitud = ++solicitudActual;

    limpiarHorarios();

    if (!fecha.value || !servicio.value) {
      mostrarMensaje('Selecciona un servicio y una fecha para consultar los horarios.');
      return;
    }

    mostrarMensaje('Consultando horarios disponibles...');

    var parametros = new URLSearchParams({
      fecha: fecha.value,
      idServicio: servicio.value,
      idVeterinario: veterinario.value
    });

    try {
      var respuesta = await fetch(
        formulario.dataset.horariosUrl + '?' + parametros.toString(),
        {
          method: 'GET',
          credentials: 'same-origin',
          headers: {
            Accept: 'application/json'
          }
        }
      );

      var resultado = await respuesta.json();

      if (numeroSolicitud !== solicitudActual) return;

      if (!respuesta.ok) {
        throw new Error(resultado.error || 'No fue posible consultar los horarios.');
      }

      var horarios = Array.isArray(resultado.horarios)
        ? resultado.horarios
        : [];

      if (horarios.length === 0) {
        mostrarMensaje('No hay horarios disponibles para los datos seleccionados.');
        return;
      }

      if (selectHora) {
        horarios.forEach(function (horario) {
          var op = document.createElement('option');
          op.value = horario.hora;
          op.textContent = horario.hora;
          selectHora.appendChild(op);
        });
        selectHora.onchange = function () {
          var elegido = horarios.find(function (h) { return h.hora === selectHora.value; });
          hora.value = selectHora.value;
          if (duracion) {
            duracion.textContent = elegido
              ? 'El bloque se calcula según la duración del servicio: ' + elegido.hora + ' - ' + elegido.horaFin + '.'
              : '';
          }
        };
        mostrarMensaje('Selecciona una hora disponible.');
        return;
      }

      horarios.forEach(function (horario) {
        var boton = document.createElement('button');

        boton.type = 'button';
        boton.className = 'hora-disponible';
        boton.textContent = horario.hora;
        boton.setAttribute('aria-pressed', 'false');

        boton.addEventListener('click', function () {
          seleccionarHorario(boton, horario);
        });

        contenedor.appendChild(boton);
      });

      mostrarMensaje('Selecciona una hora disponible.');
    } catch (error) {
      if (numeroSolicitud !== solicitudActual) return;

      limpiarHorarios();
      mostrarMensaje(error.message || 'Ocurrió un error al consultar los horarios.');
    }
  }

  fecha.addEventListener('change', consultarHorarios);
  servicio.addEventListener('change', consultarHorarios);
  veterinario.addEventListener('change', consultarHorarios);

  formulario.addEventListener('submit', function (evento) {
    if (!hora.value) {
      evento.preventDefault();
      mostrarMensaje('Selecciona una hora disponible antes de enviar la solicitud.');
    }
  });

  if (fecha.value && servicio.value) {
    consultarHorarios();
  }
})();


/* Confirmación con ventana propia (la política de seguridad bloquea confirm() en línea).
   Uso: <form data-confirmar="¿Seguro?" data-confirmar-si="Sí, continuar"> */
document.addEventListener('submit', function (ev) {
  var f = ev.target;
  if (!f || !f.hasAttribute || !f.hasAttribute('data-confirmar')) return;
  if (f.dataset.confirmado === '1') return;
  ev.preventDefault();

  var fondo = document.createElement('div');
  fondo.className = 'modal-confirmar-fondo';
  fondo.innerHTML =
    '<div class="modal-confirmar" role="alertdialog" aria-modal="true">' +
    '<p class="modal-confirmar-texto"></p>' +
    '<div class="modal-confirmar-botones">' +
    '<button type="button" class="btn-confirmar-si"></button>' +
    '<button type="button" class="btn-confirmar-no">No, volver</button>' +
    '</div></div>';
  fondo.querySelector('.modal-confirmar-texto').textContent = f.getAttribute('data-confirmar');
  fondo.querySelector('.btn-confirmar-si').textContent = f.getAttribute('data-confirmar-si') || 'Sí, continuar';
  document.body.appendChild(fondo);

  function cerrar() { fondo.remove(); document.removeEventListener('keydown', alTeclear); }
  function alTeclear(e) { if (e.key === 'Escape') cerrar(); }
  document.addEventListener('keydown', alTeclear);
  fondo.querySelector('.btn-confirmar-no').addEventListener('click', cerrar);
  fondo.addEventListener('click', function (e) { if (e.target === fondo) cerrar(); });
  fondo.querySelector('.btn-confirmar-si').addEventListener('click', function () {
    f.dataset.confirmado = '1';
    cerrar();
    if (f.requestSubmit) f.requestSubmit(); else f.submit();
  });
  fondo.querySelector('.btn-confirmar-no').focus();
});
