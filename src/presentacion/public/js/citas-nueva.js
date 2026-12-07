(function () {
var servicio = document.getElementById('idServicio');
var vet = document.getElementById('idVeterinario');
var fecha = document.getElementById('fecha');
var hora = document.getElementById('hora');

function cargarHorarios() {
if (!servicio || !vet || !fecha || !hora) return;
if (!servicio.value || !vet.value || !fecha.value) return;
hora.innerHTML = '<option value="">Consultando...</option>';
var url = '/citas/disponibilidad?idServicio=' + encodeURIComponent(servicio.value)
  + '&idVeterinario=' + encodeURIComponent(vet.value)
  + '&fecha=' + encodeURIComponent(fecha.value);
fetch(url, { credentials: 'same-origin' })
  .then(function (r) { return r.json(); })
  .then(function (j) {
    var huecos = (j && j.huecos) || [];
    if (!huecos.length) {
      hora.innerHTML = '<option value="">Sin horarios disponibles</option>';
      return;
    }
    hora.innerHTML = '<option value="">Seleccione una hora</option>' + huecos.map(function (x) {
      return '<option value="' + x + '">' + x + '</option>';
    }).join('');
  })
  .catch(function () {
    hora.innerHTML = '<option value="">No se pudieron cargar los horarios</option>';
  });
}

[servicio, vet, fecha].forEach(function (el) {
if (el) el.addEventListener('change', cargarHorarios);
});

var buscador = document.getElementById('busquedaPaciente');
if (buscador) {
var select = document.getElementById('idPaciente');
var temporizador = null;
buscador.addEventListener('input', function () {
  clearTimeout(temporizador);
  temporizador = setTimeout(function () {
    var q = buscador.value.trim();
    if (q.length < 2) return;
    fetch('/citas/pacientes?q=' + encodeURIComponent(q), { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var ps = (j && j.pacientes) || [];
        if (!ps.length) {
          select.innerHTML = '<option value="">Sin resultados</option>';
          return;
        }
        select.innerHTML = ps.map(function (p) {
          var t = p.nombre + ' (' + p.propietario + ')';
          return '<option value="' + p.idPaciente + '">' + t.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</option>';
        }).join('');
      });
  }, 300);
});
}
})();
