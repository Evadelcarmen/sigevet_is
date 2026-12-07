(() => {
  const $ = id => document.getElementById(id);
  const modal = $('gc-modal-editar');
  const form = $('gc-form-editar');
  const filas = [...document.querySelectorAll('.gc-fila')];
  let fila = null;

  const normalizar = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

  $('gc-buscar').addEventListener('input', e => {
    const q = normalizar(e.target.value);
    let visibles = 0;
    filas.forEach(f => {
      f.hidden = !normalizar(f.dataset.nombre + ' ' + f.dataset.correo).includes(q);
      if (!f.hidden) visibles++;
    });
    $('gc-vacio').hidden = visibles > 0;
  });

  // Cerrar al hacer clic fuera del cuadro
  [modal].forEach(d => d.addEventListener('mousedown', e => {
    const r = d.getBoundingClientRect();
    if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
  }));

  filas.forEach(f => f.querySelector('.gc-editar').addEventListener('click', () => {
    fila = f;
    $('gc-nombre').value = f.dataset.nombre;
    const rol = $('gc-rol');
    rol.querySelectorAll('[data-extra]').forEach(o => o.remove());
    const esPropietario = f.dataset.rol === 'Propietario';
    if (esPropietario) {
      const o = new Option('Propietario', 'Propietario');
      o.dataset.extra = '1';
      rol.add(o);
    }
    rol.value = f.dataset.rol;
    // De un propietario solo se puede cambiar el estado
    rol.disabled = esPropietario;
    $('gc-nombre').disabled = esPropietario;
    $('gc-activa').checked = f.dataset.activa === '1';
    $('gc-desactivar').textContent = f.dataset.activa === '1' ? 'Desactivar' : 'Activar';
    modal.showModal();
  }));

  form.addEventListener('submit', e => {
    const activaAntes = fila.dataset.activa === '1';
    const boton = e.submitter && e.submitter.id === 'gc-desactivar';
    const nombre = boton ? fila.dataset.nombre : $('gc-nombre').value.trim();
    const rol = boton ? fila.dataset.rol : $('gc-rol').value;
    const activa = boton ? !activaAntes : $('gc-activa').checked;
    const cambioDatos = nombre !== fila.dataset.nombre || rol !== fila.dataset.rol;

    if (!cambioDatos && activa === activaAntes) {
      e.preventDefault();
      modal.close();
      return;
    }

    $('gc-estado').value = activa ? '1' : '0';
    // Solo estado: ruta que ya existe. Nombre o rol: ruta /editar.
    form.action = '/administracion/cuentas/' + encodeURIComponent(fila.dataset.id) +
      (cambioDatos ? '/editar' : '/estado');
  });
})();
