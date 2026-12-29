// Calcula en qué capítulo va cada rol y qué falta por hacer en una serie (lo usa /status).
// Un capítulo necesita TL y CL; con los dos listos pasa a TP, y con TP queda terminado.
export const ROLES_AVANCE = ['TL', 'CL', 'TP'];
const MAX_RELLENO = 200; // evita listas enormes si alguien registró un número equivocado

export function calcularAvance(registros) {
  const caps = new Map(); // capítulo → { TL: fecha, CL: fecha, TP: fecha } (primera vez que se registró)
  const va = { TL: null, CL: null, TP: null }; // capítulo más alto de cada rol

  for (const r of registros) {
    if (!ROLES_AVANCE.includes(r.rol)) continue;
    const cap = Number(r.capitulo);
    const hecho = caps.get(cap) ?? {};
    hecho[r.rol] = Math.min(hecho[r.rol] ?? Infinity, new Date(r.creado_en).getTime());
    caps.set(cap, hecho);
    va[r.rol] = Math.max(va[r.rol] ?? -Infinity, cap);
  }
  if (!caps.size) return null;

  // En proceso: lo que va después del último TP, incluidos los números que nadie registró todavía
  const numeros = [...caps.keys()];
  const tope = Math.max(...numeros);
  const enProceso = new Set(numeros.filter((c) => c > (va.TP ?? -Infinity)));
  const inicio = Math.floor(va.TP ?? Math.min(...numeros)) + 1;
  if (tope - inicio <= MAX_RELLENO) for (let c = inicio; c < tope; c++) enProceso.add(c);

  // "desde" es cuándo quedó listo para ese rol el capítulo que más tiempo lleva esperando
  const pendientes = Object.fromEntries(ROLES_AVANCE.map((rol) => [rol, { caps: [], desde: null }]));
  const anotar = (rol, cap, desde) => {
    const p = pendientes[rol];
    p.caps.push(cap);
    if (desde && (!p.desde || desde < p.desde)) p.desde = desde;
  };
  for (const cap of enProceso) {
    const { TL, CL } = caps.get(cap) ?? {};
    if (TL && CL) anotar('TP', cap, Math.max(TL, CL));
    if (!TL) anotar('TL', cap, CL);
    if (!CL) anotar('CL', cap, TL);
  }
  return { va, pendientes };
}
