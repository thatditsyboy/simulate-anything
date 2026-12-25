export default {
  lang: 'es',
  title: '¿Cuánta mercancía debo tener?',
  pitch: 'Para tiendas pequeñas, clínicas y bancos de alimentos: cuándo pedir para no quedarte sin nada.',
  domain: 'Vida diaria',
  lever: { say: (v) => `haz el pedido cuando queden ${v}` },
  outcome: { label: 'Lo que queda cuando llega el pedido', unit: 'unidades' },
  params: {
    sold: { label: 'Usado o vendido cada día pasado', of: 'días', help: 'Un solo producto. Cifras reales, también los ceros. Mejor dos semanas o más.' },
    shelf: { label: 'Unidades que quedan cuando pides más' },
    days: { label: 'Días hasta que llega el pedido' },
    late: { label: 'Pedidos que llegan tarde', unit: '%' },
    delay: { label: 'Máximo de días de retraso' },
    change: { label: 'Más o menos movimiento de lo normal', unit: '%', help: 'Unas fiestas pueden ser 50. Un mes flojo, -20.' },
    goal: { label: 'Objetivo: unidades que aún quedan' },
  },
  stations: { shelf: 'En la estantería', sold: 'Usado o vendido', missed: 'Lo piden y no queda', spare: 'Queda al llegar' },
  clock: (t) => `Día ${Math.max(1, Math.ceil(t))}`,
  assumptions: [
    'Cada día que viene se parece a uno de tus días pasados, elegido al azar.',
    'Un pedido tardío puede retrasarse cualquier número de días hasta el máximo, con la misma probabilidad.',
    'El pedido llega antes de abrir, tras la espera completa.',
  ],
  missing: ['Cosas que se estropean o caducan', 'Días de la semana con siempre más movimiento', 'Lo que cuesta guardar mercancía de más', 'Días pasados en los que ya no quedaba nada, que parecen más flojos de lo que fueron'],
  verdict: (s, p) => {
    const rough = p.sold.length < 10 ? ` Se basa en solo ${p.sold.length} ${p.sold.length === 1 ? 'día pasado' : 'días pasados'}, así que tómalo como una idea aproximada.` : ''
    const typical = s.p50 > 0 ? `Lo normal es que queden ${s.p50} cuando llega el pedido.` : s.p50 === 0 ? 'Lo normal es que el pedido llegue justo cuando ya no queda nada.' : `Lo normal es que se acabe antes y te falten ${-s.p50}.`
    return `${typical} ${s.chance >= 0.98 ? 'Podrías pedir más tarde y guardar menos.' : s.chance >= 0.8 ? 'Rara vez te quedarás sin nada.' : s.chance >= 0.4 ? 'Un día de mucho movimiento o un retraso bastan para vaciar la estantería.' : 'Pide antes o busca un proveedor más rápido.'}${rough}`
  },
  checks: [
    '5 al día durante 4 días gastan exactamente 20',
    'Binomial exacta: días de 0 o 10, 4 días, 20 guardadas. Bastan en 11 de 16 casos, el 68,75%',
    'La mitad de los pedidos tarda de 1 a 3 días más, 2 de media, a 5,5 al día: 30 - 5,5 x (4 + 0,5 x 2) = 2,5',
  ],
}
