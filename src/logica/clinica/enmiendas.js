'use strict';
// La tabla Enmienda_Clinica no tiene columnas para el nuevo valor ni para la observacion de Direccion,
// y el diseño de la base esta cerrado. Ambos se guardan dentro de Justificacion con separadores fijos.
const SEP_VALOR = '\n--- Nuevo valor ---\n';
const SEP_OBS = '\n--- Observación de Dirección ---\n';

const ESTADO = Object.freeze({ DIRECTA: 'Directa', PENDIENTE: 'Pendiente', APROBADA: 'Aprobada', RECHAZADA: 'Rechazada' });

// Nombre visible del campo (se guarda en CampoCorregido) -> columna de Consulta.
const CAMPOS = Object.freeze({
  Peso: 'Peso',
  'Signos y observaciones': 'Signos',
  Diagnóstico: 'Diagnostico',
  Tratamiento: 'Tratamiento',
  Recomendaciones: 'Recomendaciones',
  'Fecha sugerida de revisión': 'FechaSugeridaRevision',
});

const limpiar = (t) => String(t || '').replace(/\r\n/g, '\n').replace(/^---/gm, '- - -').trim();

function empaquetar({ motivo, nuevoValor, observacion }) {
  let s = `${limpiar(motivo)}${SEP_VALOR}${limpiar(nuevoValor)}`;
  if (observacion) s += `${SEP_OBS}${limpiar(observacion)}`;
  return s;
}

function desempaquetar(justificacion) {
  const [antes, observacion = ''] = String(justificacion || '').split(SEP_OBS);
  const [motivo, nuevoValor = ''] = antes.split(SEP_VALOR);
  return { motivo, nuevoValor, observacion };
}

const aplica = (e) => e.Estado === ESTADO.DIRECTA || e.Estado === ESTADO.APROBADA;

// Valor vigente de un campo: el original, o el de la ultima enmienda valida (lista en orden cronologico).
function valorVigente(consulta, enmiendas, campo) {
  const validas = enmiendas.filter((e) => e.CampoCorregido === campo && aplica(e));
  if (validas.length) return desempaquetar(validas[validas.length - 1].Justificacion).nuevoValor;
  const v = consulta[CAMPOS[campo]];
  return v === null || v === undefined ? '' : String(v);
}

module.exports = { ESTADO, CAMPOS, empaquetar, desempaquetar, valorVigente };
