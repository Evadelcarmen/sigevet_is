
'use strict';

(function () {
  const formulario = document.getElementById('form-transferencia');
  if (!formulario) return;

  const $ = (id) => document.getElementById(id);

  let pacienteSeleccionado = null;
  let propietarioSeleccionado = null;

  const resultadosPaciente = $('ui08-resultados-paciente');
  const resultadosPropietario = $('ui08-resultados-propietario');

  // Obtener o crear el contenedor del historial clínico.
  function obtenerContenedorHistorial() {
    let contenedor = $('ui08-historial-paciente');

    if (!contenedor) {
      contenedor = document.createElement('div');
      contenedor.id = 'ui08-historial-paciente';
      contenedor.className = 'ui08-history';

      $('ui08-detalle-paciente').insertAdjacentElement(
        'afterend',
        contenedor
      );
    }

    return contenedor;
  }

  const historialPaciente = obtenerContenedorHistorial();

  function mostrarMensaje(mensaje) {
    $('ui08-mensaje').textContent = mensaje || '';
  }

  function actualizarBoton() {
    $('ui08-transferir').disabled = !(
      pacienteSeleccionado &&
      propietarioSeleccionado &&
      $('ui08-confirmar').checked
    );
  }

  function crearBoton(texto, accion) {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'ui08-result';
    boton.textContent = texto;
    boton.addEventListener('click', accion);
    return boton;
  }

  function agregarTexto(contenedor, etiqueta, valor) {
    const parrafo = document.createElement('p');
    const negrita = document.createElement('strong');

    negrita.textContent = etiqueta + ': ';

    parrafo.appendChild(negrita);
    parrafo.appendChild(
      document.createTextNode(valor || 'No registrado')
    );

    contenedor.appendChild(parrafo);
  }

  function formatearFecha(valor) {
    if (!valor) return 'No registrada';

    const fecha = new Date(valor);

    if (Number.isNaN(fecha.getTime())) {
      return String(valor);
    }

    return new Intl.DateTimeFormat('es-MX', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }).format(fecha);
  }

  function crearSeccion(titulo) {
    const seccion = document.createElement('h4');
    seccion.textContent = titulo;
    historialPaciente.appendChild(seccion);
  }

  function crearElementoHistorial() {
    const elemento = document.createElement('div');
    elemento.className = 'ui08-history-item';
    historialPaciente.appendChild(elemento);
    return elemento;
  }

  // Consultar el historial clínico del paciente seleccionado.
  async function cargarHistorial(idPaciente) {
    historialPaciente.replaceChildren();

    const estado = document.createElement('p');
    estado.className = 'ui08-history-status';
    estado.textContent = 'Consultando historial clínico...';
    historialPaciente.appendChild(estado);

    try {
      const respuesta = await fetch(
        `/personas/titularidad/${encodeURIComponent(idPaciente)}/historial`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json'
          },
          credentials: 'same-origin',
          cache: 'no-store'
        }
      );

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          datos.error || 'No fue posible consultar el historial clínico.'
        );
      }

      // Evitar mostrar el historial de otro paciente.
      if (
        !pacienteSeleccionado ||
        String(pacienteSeleccionado.idPaciente) !== String(idPaciente)
      ) {
        return;
      }

      renderizarHistorial(datos);

    } catch (error) {
      historialPaciente.replaceChildren();

      const mensaje = document.createElement('p');
      mensaje.className = 'ui08-history-status';
      mensaje.textContent = error.message;

      historialPaciente.appendChild(mensaje);
    }
  }

  // Mostrar consultas y vacunas.
  function renderizarHistorial(datos) {
    historialPaciente.replaceChildren();

    const titulo = document.createElement('h3');
    titulo.textContent = 'HISTORIAL CLÍNICO';
    historialPaciente.appendChild(titulo);

    // Resumen de consultas.
    const resumen = document.createElement('div');
    resumen.className = 'ui08-history-summary';

    const total = document.createElement('strong');
    total.textContent = `Total de consultas registradas: ${Number(datos.totalConsultas) || 0}`;

    resumen.appendChild(total);
    historialPaciente.appendChild(resumen);

    // Consultas recientes.
    crearSeccion('CONSULTAS RECIENTES');

    const consultas = Array.isArray(datos.consultas)
      ? datos.consultas
      : [];

    if (!consultas.length) {
      const mensaje = document.createElement('p');
      mensaje.className = 'ui08-history-status';
      mensaje.textContent = 'Este paciente todavía no tiene consultas registradas.';
      historialPaciente.appendChild(mensaje);
    } else {
      consultas.forEach(consulta => {
        const elemento = crearElementoHistorial();

        const encabezado = document.createElement('strong');
        encabezado.textContent =
          `Consulta del ${formatearFecha(consulta.fecha)}`;

        elemento.appendChild(encabezado);

        agregarTexto(elemento, 'Diagnóstico', consulta.diagnostico);
        agregarTexto(elemento, 'Tratamiento', consulta.tratamiento);
        agregarTexto(elemento, 'Recomendaciones', consulta.recomendaciones);
        agregarTexto(
          elemento,
          'Próxima revisión',
          formatearFecha(consulta.fechaRevision)
        );
      });
    }

    // Vacunas aplicadas.
    crearSeccion('CARTILLA DE VACUNACIÓN');

    const vacunas = Array.isArray(datos.vacunas)
      ? datos.vacunas
      : [];

    if (!vacunas.length) {
      const mensaje = document.createElement('p');
      mensaje.className = 'ui08-history-status';
      mensaje.textContent = 'Este paciente no tiene vacunas registradas.';
      historialPaciente.appendChild(mensaje);
    } else {
      vacunas.forEach(vacuna => {
        const elemento = crearElementoHistorial();

        const encabezado = document.createElement('strong');
        encabezado.textContent = vacuna.nombre || 'Vacuna sin nombre';

        elemento.appendChild(encabezado);

        agregarTexto(
          elemento,
          'Fecha de aplicación',
          formatearFecha(vacuna.fechaAplicacion)
        );

        agregarTexto(elemento, 'Dosis', vacuna.dosis);

        agregarTexto(
          elemento,
          'Próxima aplicación',
          formatearFecha(vacuna.proximaAplicacion)
        );
      });
    }

    const nota = document.createElement('p');
    nota.className = 'ui08-history-muted';
    nota.textContent =
      'Este historial es de consulta y permanece asociado al paciente durante el cambio de titularidad.';

    historialPaciente.appendChild(nota);
  }

  // Buscar pacientes y propietarios.
  async function buscar(texto) {
    const respuesta = await fetch(
      '/personas/titularidad/buscar?busqueda=' +
      encodeURIComponent(texto),
      {
        headers: {
          Accept: 'application/json'
        },
        credentials: 'same-origin'
      }
    );

    const datos = await respuesta.json();

    if (!respuesta.ok) {
      throw new Error(datos.error || 'No fue posible realizar la búsqueda.');
    }

    return Array.isArray(datos)
      ? datos
      : (datos.resultados || []);
  }

  // =====================================================
  // BUSCAR PACIENTE
  // =====================================================

  $('ui08-btn-paciente').addEventListener('click', async () => {
    const texto = $('ui08-buscar-paciente').value.trim();

    resultadosPaciente.replaceChildren();

    pacienteSeleccionado = null;
    $('ui08-id-paciente').value = '';

    $('ui08-detalle-paciente').textContent =
      'Seleccione un paciente de los resultados.';

    historialPaciente.replaceChildren();

    actualizarBoton();
    mostrarMensaje('');

    if (!texto) {
      mostrarMensaje('Escriba el nombre del paciente.');
      return;
    }

    try {
      const filas = await buscar(texto);
      const pacientes = filas.filter(f => f.idPaciente);

      if (!pacientes.length) {
        resultadosPaciente.textContent = 'No se encontraron pacientes.';
        return;
      }

      pacientes.forEach(fila => {
        const boton = crearBoton(
          `${fila.nombrePaciente || fila.Nombre} - ${fila.nombrePropietario}`,
          async () => {
            pacienteSeleccionado = fila;

            $('ui08-id-paciente').value = fila.idPaciente;

            $('ui08-detalle-paciente').textContent =
              `Paciente: ${fila.nombrePaciente || fila.Nombre} | ` +
              `Titular actual: ${fila.nombrePropietario}`;

            resultadosPaciente.replaceChildren();

            actualizarBoton();

            await cargarHistorial(fila.idPaciente);
          }
        );

        resultadosPaciente.appendChild(boton);
      });

    } catch (error) {
      mostrarMensaje(error.message);
    }
  });

  // =====================================================
  // BUSCAR NUEVO PROPIETARIO
  // =====================================================

  $('ui08-btn-propietario').addEventListener('click', async () => {
    const texto = $('ui08-buscar-propietario').value.trim();

    resultadosPropietario.replaceChildren();

    propietarioSeleccionado = null;
    $('ui08-id-propietario').value = '';

    $('ui08-detalle-propietario').textContent =
      'Seleccione un propietario de los resultados.';

    actualizarBoton();
    mostrarMensaje('');

    if (!texto) {
      mostrarMensaje('Escriba el nombre del propietario.');
      return;
    }

    try {
      const filas = await buscar(texto);
      const propietarios = new Map();

      filas.forEach(fila => {
        if (
          fila.idPropietario &&
          (fila.estado === true || Number(fila.estado) === 1)
        ) {
          propietarios.set(fila.idPropietario, fila);
        }
      });

      if (!propietarios.size) {
        resultadosPropietario.textContent =
          'No se encontraron propietarios activos.';
        return;
      }

      propietarios.forEach(fila => {
        const boton = crearBoton(
          fila.nombrePropietario,
          () => {
            propietarioSeleccionado = fila;

            $('ui08-id-propietario').value = fila.idPropietario;

            $('ui08-detalle-propietario').textContent =
              `Seleccionado: ${fila.nombrePropietario} | ` +
              `Teléfono: ${fila.telefono || 'No registrado'} | ` +
              `Correo: ${fila.correo || 'No registrado'}`;

            resultadosPropietario.replaceChildren();

            actualizarBoton();
          }
        );

        resultadosPropietario.appendChild(boton);
      });

    } catch (error) {
      mostrarMensaje(error.message);
    }
  });

  // =====================================================
  // CONFIRMAR TRANSFERENCIA
  // =====================================================

  $('ui08-confirmar').addEventListener('change', actualizarBoton);

  formulario.addEventListener('submit', evento => {
    if (
      !pacienteSeleccionado ||
      !propietarioSeleccionado ||
      !$('ui08-confirmar').checked
    ) {
      evento.preventDefault();

      mostrarMensaje(
        'Seleccione el paciente, el nuevo propietario y confirme la transferencia.'
      );
    }
  });

})();
