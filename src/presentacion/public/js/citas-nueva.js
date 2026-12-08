document.addEventListener("DOMContentLoaded", () => {
  // ---- Autocompletado de mascota / propietario (recepción) ----
  const entrada = document.getElementById("busquedaPaciente");
  const selPaciente = document.getElementById("idPaciente");
  if (entrada && selPaciente && selPaciente.tagName === "SELECT") {
    const lista = document.createElement("ul");
    lista.className = "sugerencias-lista d-none";
    lista.setAttribute("role", "listbox");
    entrada.parentNode.insertBefore(lista, selPaciente);
    let temporizador = null;
    let pedido = 0;

    const ocultar = () => lista.classList.add("d-none");
    const elegir = (p) => {
      selPaciente.innerHTML = "";
      const op = document.createElement("option");
      op.value = p.idPaciente;
      op.textContent = p.nombre + (p.especie ? " · " + p.especie : "") + " — " + p.propietario;
      selPaciente.appendChild(op);
      selPaciente.value = String(p.idPaciente);
      entrada.value = p.propietario;
      ocultar();
    };

    async function buscar() {
      const q = entrada.value.trim();
      if (q.length < 2) { ocultar(); return; }
      const mio = ++pedido;
      try {
        const res = await fetch("/citas/pacientes?q=" + encodeURIComponent(q), { headers: { Accept: "application/json" } });
        if (!res.ok || mio !== pedido) return;
        const data = await res.json();
        lista.innerHTML = "";
        if (!data.ok || !data.pacientes.length) {
          const vacio = document.createElement("li");
          vacio.className = "sugerencia-vacia";
          vacio.textContent = "Sin coincidencias. Revise el nombre o busque por correo o teléfono.";
          lista.appendChild(vacio);
        } else {
          data.pacientes.forEach((p) => {
            const li = document.createElement("li");
            li.setAttribute("role", "option");
            const t = document.createElement("strong");
            t.textContent = p.propietario;
            const sub = document.createElement("span");
            sub.textContent = p.nombre + (p.especie ? " · " + p.especie : "") + (p.raza ? " · " + p.raza : "");
            li.appendChild(t);
            li.appendChild(sub);
            li.addEventListener("mousedown", (e) => { e.preventDefault(); elegir(p); });
            lista.appendChild(li);
          });
        }
        lista.classList.remove("d-none");
      } catch (e) { /* sin red: se deja escribir */ }
    }

    entrada.addEventListener("input", () => {
      selPaciente.innerHTML = '<option value="">Busque y seleccione una mascota</option>';
      clearTimeout(temporizador);
      temporizador = setTimeout(buscar, 250);
    });
    entrada.addEventListener("focus", () => { if (entrada.value.trim().length >= 2 && lista.children.length) lista.classList.remove("d-none"); });
    entrada.addEventListener("blur", () => setTimeout(ocultar, 150));
    entrada.addEventListener("keydown", (e) => { if (e.key === "Escape") ocultar(); });
  }

  const selectVet = document.getElementById("idVeterinario");
  const selectServ = document.getElementById("idServicio");
  const inputFecha = document.getElementById("fecha");
  const contenedorHoras = document.getElementById("contenedor-horas");
  const inputHora = document.getElementById("horaSeleccionada");

  // Si no estamos en la página de citas, no hacer nada
  if (!contenedorHoras || !inputHora) return;

  async function cargarHorarios() {
    const vet = selectVet.value;
    const serv = selectServ.value;
    const fecha = inputFecha.value;

    if (!vet || !serv || !fecha) return;

    contenedorHoras.innerHTML = '<span style="grid-column: 1 / -1; font-size: 13px; color: #64748b;">Buscando horarios...</span>';
    inputHora.value = '';

    try {
      const res = await fetch('/citas/disponibilidad?idVeterinario=' + vet + '&idServicio=' + serv + '&fecha=' + fecha);
      
      if (!res.ok) {
          console.error("Error en la petición:", res.status);
          contenedorHoras.innerHTML = '<span style="grid-column: 1 / -1; color: #dc2626; font-size: 13px;">Error del servidor al buscar horarios.</span>';
          return;
      }

      const data = await res.json();

      if (data.ok && data.huecos && data.huecos.length > 0) {
        contenedorHoras.innerHTML = data.huecos.map(h => 
          '<button type="button" class="btn-hora" data-hora="' + h + '" style="padding: 8px; border: 1px solid #cbd5e1; border-radius: 20px; background: white; cursor: pointer; font-size: 13px; font-weight: 500; transition: all 0.2s;">' + h + '</button>'
        ).join('');

        document.querySelectorAll('.btn-hora').forEach(btn => {
          btn.addEventListener('click', (e) => {
            document.querySelectorAll('.btn-hora').forEach(b => {
              b.style.background = 'white';
              b.style.color = '#334155';
              b.style.border = '1px solid #cbd5e1';
            });
            const btnActivo = e.currentTarget;
            btnActivo.style.background = '#166534';
            btnActivo.style.color = 'white';
            btnActivo.style.border = '1px solid #166534';
            inputHora.value = btnActivo.dataset.hora;
          });
        });
      } else {
        contenedorHoras.innerHTML = '<span style="grid-column: 1 / -1; color: #dc2626; font-size: 13px; font-weight: 500;">No hay horarios disponibles para esta selección.</span>';
      }
    } catch (error) {
      console.error("Error de red:", error);
      contenedorHoras.innerHTML = '<span style="grid-column: 1 / -1; color: #dc2626; font-size: 13px;">Error al cargar horarios. Revise la consola.</span>';
    }
  }

  selectVet.addEventListener("change", cargarHorarios);
  selectServ.addEventListener("change", cargarHorarios);
  inputFecha.addEventListener("change", cargarHorarios);
  
  // Ejecuta la carga inicial si los campos ya tienen datos
  cargarHorarios();
});