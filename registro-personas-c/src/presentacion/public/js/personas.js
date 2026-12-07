
'use strict';

(function () {
  const formulario = document.getElementById('form-registro-personas');

  if (formulario) {

  const campoNombre = formulario.elements.namedItem('nombrecompleto');
  const campoCorreo = formulario.elements.namedItem('correo');
  const campoTelefono = formulario.elements.namedItem('telefono');
  const tokenCSRF = formulario.elements.namedItem('_csrf');
  const tokenRevision = formulario.elements.namedItem('tokenRevision');
  const confirmarDuplicado = formulario.elements.namedItem('confirmarDuplicado');
  const zonaResultados = document.getElementById('resultados-duplicados');
  const botonRegistro = formulario.querySelector('button[type="submit"]');

  if (
    !campoNombre ||
    !campoCorreo ||
    !campoTelefono ||
    !tokenCSRF ||
    !tokenRevision ||
    !confirmarDuplicado ||
    !zonaResultados ||
    !botonRegistro
  ) {
    console.error('Faltan elementos necesarios en el formulario de personas.');
    return;
  }

  let revisionAutorizada = false;
  let revisando = false;
  let requiereConfirmacion = false;

  function limpiarRevision() {
    revisionAutorizada = false;
    requiereConfirmacion = false;
    tokenRevision.value = '';
    confirmarDuplicado.value = 'no';
    zonaResultados.replaceChildren();
  }

  function mostrarMensaje(mensaje, tipo) {
    const alerta = document.createElement('div');
    alerta.className = `alert-banner ${tipo}`;
    alerta.setAttribute('role', 'alert');
    alerta.textContent = mensaje;
    zonaResultados.replaceChildren(alerta);
  }

  function mostrarCoincidencias(resultados) {
    const contenedor = document.createElement('div');
    contenedor.className = 'card-panel';

    const titulo = document.createElement('h3');
    titulo.className = 'section-heading';
    titulo.textContent = 'Posibles propietarios registrados';

    const descripcion = document.createElement('p');
    descripcion.textContent =
      'Se encontraron registros similares. Verifique la información antes de continuar.';

    const lista = document.createElement('ul');

    resultados.forEach((persona) => {
      const elemento = document.createElement('li');

      const nombre = document.createElement('strong');
      nombre.textContent = persona.nombrePropietario || 'Nombre no disponible';

      const correo = document.createElement('span');
      correo.textContent = ` | Correo: ${persona.correo || 'No disponible'}`;

      const telefono = document.createElement('span');
      telefono.textContent = ` | Teléfono: ${persona.telefono || 'No disponible'}`;

      elemento.append(nombre, correo, telefono);
      lista.appendChild(elemento);
    });

    const etiqueta = document.createElement('label');
    etiqueta.className = 'form-group';

    const casilla = document.createElement('input');
    casilla.type = 'checkbox';
    casilla.id = 'confirmar-duplicados';

    const texto = document.createElement('span');
    texto.textContent =
      'He revisado las coincidencias y deseo continuar con el registro.';

    etiqueta.append(casilla, texto);
    contenedor.append(titulo, descripcion, lista, etiqueta);

    const alerta = document.createElement('div');
    alerta.className = 'alert-banner error';
    alerta.setAttribute('role', 'alert');
    alerta.textContent =
      'Se detectaron registros similares; verifique antes de crear un nuevo expediente.';

    zonaResultados.replaceChildren(alerta, contenedor);

    casilla.addEventListener('change', function () {
      confirmarDuplicado.value = casilla.checked ? 'si' : 'no';
    });
  }

  async function revisarDuplicados() {
    const datos = new URLSearchParams();

    datos.set('nombrecompleto', campoNombre.value.trim());
    datos.set('correo', campoCorreo.value.trim());
    datos.set('telefono', campoTelefono.value.trim());

    const respuesta = await fetch('/personas/registro/duplicados', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'X-CSRF-Token': tokenCSRF.value
      },
      body: datos.toString(),
      credentials: 'same-origin'
    });

    const resultado = await respuesta.json();

    if (!respuesta.ok) {
      const mensaje = resultado.errores
        ? resultado.errores.map((error) => error.msg).join(' ')
        : resultado.error || 'No fue posible revisar los posibles duplicados.';

      throw new Error(mensaje);
    }

    return resultado;
  }

  formulario.addEventListener('submit', async function (evento) {

    // Permitir el envío normal después de una revisión autorizada.
    if (revisionAutorizada) {
      revisionAutorizada = false;
      return;
    }

    // Si ya se revisaron coincidencias, conservar el token.
    if (tokenRevision.value && requiereConfirmacion) {
      if (confirmarDuplicado.value !== 'si') {
        evento.preventDefault();

        mostrarMensaje(
          'Debe confirmar que revisó las coincidencias antes de continuar.',
          'error'
        );

        return;
      }

      // El backend verificará nuevamente la revisión.
      revisionAutorizada = true;
      return;
    }

    evento.preventDefault();

    if (revisando) return;

    if (!formulario.reportValidity()) return;

    revisando = true;
    botonRegistro.disabled = true;
    botonRegistro.textContent = 'Revisando registros...';

    try {
      limpiarRevision();

      const resultado = await revisarDuplicados();

      if (!resultado.tokenRevision) {
        throw new Error('No se recibió la autorización de revisión.');
      }

      tokenRevision.value = resultado.tokenRevision;

      if (resultado.hayCoincidencias) {
        requiereConfirmacion = true;
        mostrarCoincidencias(resultado.resultados || []);
        return;
      }

      mostrarMensaje(
        'No se encontraron posibles propietarios duplicados. Puede continuar con el registro.',
        'success'
      );

      revisionAutorizada = true;
      formulario.requestSubmit();

    } catch (error) {
      limpiarRevision();
      mostrarMensaje(error.message, 'error');

    } finally {
      revisando = false;
      botonRegistro.disabled = false;
      botonRegistro.textContent = 'Registrar propietario y mascota';
    }
  });

  [campoNombre, campoCorreo, campoTelefono].forEach((campo) => {
    campo.addEventListener('input', limpiarRevision);
  });
}
  
  // UI-06: filtros de búsqueda de propietarios y pacientes.
  const formularioBusqueda = document.getElementById('form-busqueda-personas');

  if (formularioBusqueda) {
    const campoBusqueda = formularioBusqueda.elements.namedItem('busqueda');

    const filtrosPermitidos = {
      todos: 'busqueda',
      propietario: 'nombrePropietario',
      paciente: 'nombrePaciente',
      telefono: 'telefono',
      correo: 'correo'
    };

    const botonesFiltro = formularioBusqueda.parentElement
      .querySelectorAll('[data-filtro]');

    botonesFiltro.forEach((boton) => {
      boton.addEventListener('click', () => {
        const tipo = boton.dataset.filtro;

        if (!Object.prototype.hasOwnProperty.call(filtrosPermitidos, tipo)) {
          return;
        }

        if (!campoBusqueda.value.trim()) {
          campoBusqueda.focus();
          return;
        }

        campoBusqueda.name = filtrosPermitidos[tipo];

        formularioBusqueda.requestSubmit();
      });
    });
  }

})();
