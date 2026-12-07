document.addEventListener("DOMContentLoaded", () => {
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