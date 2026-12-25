export default {
  lang: 'es',
  title: '¿Podré pagar el alquiler si mis ingresos cambian cada mes?',
  pitch: 'Para autónomos, conductores y trabajadores de temporada: qué colchón necesitas.',
  domain: 'Vida diaria',
  lever: { say: (v) => `empieza con ${v.toLocaleString('es-ES')} ahorrados` },
  outcome: { label: 'Meses pagados enteros antes de que uno falle', unit: 'meses' },
  params: {
    pay: { label: 'Lo que ganaste cada mes pasado', of: 'meses', help: 'Después de impuestos y gastos de trabajo, también los ceros. Cualquier moneda. Deja un espacio entre meses.' },
    bills: { label: 'Alquiler, comida y facturas al mes' },
    cut: { label: 'Reduce eso un', unit: '%' },
    saved: { label: 'Dinero ahorrado ahora' },
    shock: { label: 'Probabilidad de un gasto imprevisto cada mes', unit: '%' },
    bill: { label: 'Un gasto imprevisto típico' },
    goal: { label: 'Objetivo: meses seguidos', unit: 'meses' },
  },
  stations: { ahead: 'Meses por delante', paid: 'Pagado con ingresos', dipped: 'Pagado con ahorros', short: 'Sin poder pagar' },
  clock: (t) => `Mes ${Math.min(24, Math.floor(t) + 1)}`,
  assumptions: [
    'Cada mes que viene se parece a uno de tus meses pasados, elegido al azar.',
    'Cobras antes de que venzan las facturas del mes, y lo que sobra se ahorra.',
    'Los gastos imprevistos llegan al azar, unos pequeños y otros grandes.',
  ],
  missing: ['Meses malos seguidos, como una temporada baja', 'Préstamos, ayudas o apoyo de la familia', 'Clientes que pagan tarde e impuestos', 'La subida de los precios'],
  verdict: (s, p) => {
    const rough = p.pay.length < 6 ? ` Se basa en solo ${p.pay.length} ${p.pay.length === 1 ? 'mes pasado' : 'meses pasados'}, así que tómalo como una idea aproximada.` : ''
    const typical = s.p50 > 24 ? 'Lo normal es que pagues todo durante dos años.' : s.p50 === 0 ? 'Lo normal es que ya falte dinero el primer mes.' : `Lo normal es que pagues ${s.p50} ${s.p50 === 1 ? 'mes entero' : 'meses enteros'} y te falte dinero en el siguiente.`
    const [earn, need] = [p.pay.reduce((a, b) => a + b, 0) / p.pay.length, p.bills * (1 - p.cut / 100) + (p.shock / 100) * p.bill]
    return `${typical} ${earn < need ? 'De media ganas menos de lo que gastas, así que un colchón solo te da tiempo.' : s.chance >= 0.85 ? 'Tu colchón aguanta un mes malo.' : 'De media ganas lo suficiente. El problema es cuándo llega el dinero, y un colchón mayor ayuda con eso.'}${rough}`
  },
  checks: [
    'Ganar 100 al mes con gastos de 200 y 1.000 ahorrados paga exactamente 10 meses',
    'Ruina del jugador: 100 más o 100 menos al mes, desde 500. Tras 24 meses se sigue pagando en el 77,0% de los casos',
  ],
}
