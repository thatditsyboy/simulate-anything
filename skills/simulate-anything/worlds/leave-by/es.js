export default {
  lang: 'es',
  title: '¿A qué hora salgo para llegar a tiempo?',
  pitch: 'Para un tren, un examen o un turno temprano: con cuánta antelación basta.',
  domain: 'Vida diaria',
  lever: { say: (v) => `sal ${v} minutos antes de la hora` },
  outcome: { label: 'Minutos de sobra al llegar', unit: 'minutos' },
  params: {
    ahead: { label: 'Sales con esta antelación', unit: 'minutos' },
    walk: { label: 'Hasta la parada', unit: 'minutos' },
    every: { label: 'Pasa un autobús o tren cada', unit: 'minutos', help: 'Pon 0 si vas en coche, en bici o a pie todo el camino.' },
    skip: { label: 'Los que no pasan o van llenos', unit: '%' },
    ride: { label: 'El trayecto en un día normal', unit: 'minutos' },
    vary: { label: 'Cuánto cambia el trayecto de un día a otro', unit: '%', help: '0% significa que siempre tarda lo mismo. Con mucho tráfico suele ser un 20% o más.' },
    jam: { label: 'Probabilidad de que algo salga muy mal', unit: '%', help: 'Un accidente, una avería, una calle inundada.' },
    stuck: { label: 'Tiempo que eso suele costar', unit: 'minutos' },
    last: { label: 'Desde que bajas hasta estar en tu sitio', unit: 'minutos', help: 'El último tramo a pie, el control, las escaleras, encontrar la sala.' },
    goal: { label: 'Objetivo: minutos de sobra', unit: 'minutos' },
  },
  stations: { have: 'Minutos que tienes', move: 'En camino', wait: 'Esperando o parado', late: 'Minutos tarde', spare: 'De sobra' },
  clock: (t) => `${Math.floor(t)} min después de salir`,
  assumptions: [
    'Llegas a la parada en cualquier momento, sin mirar el horario.',
    'Cada autobús pasa o falla por su cuenta, sin depender del anterior.',
    'El trayecto y el último tramo no dependen de la hora a la que sales.',
  ],
  missing: ['La hora punta, que puede cambiar lo que tardas si sales antes', 'Perder un transbordo', 'Avisos en directo que te permiten cambiar de ruta', 'El tiempo que hace'],
  verdict: (s) => {
    const m = Math.abs(s.p50)
    const typical = s.p50 === 0 ? 'En un día normal llegas justo a tiempo.' : `En un día normal llegas ${m} ${m === 1 ? 'minuto' : 'minutos'} ${s.p50 > 0 ? 'antes' : 'tarde'}.`
    return `${typical} ${s.p10 < 0 ? `En el peor día de cada diez llegas al menos ${-s.p10} ${s.p10 === -1 ? 'minuto' : 'minutos'} tarde.` : 'Incluso en el peor día de cada diez llegas a tiempo.'}`
  },
  checks: [
    'Un autobús cada 10 minutos y 1 de cada 5 no pasa: 10 / 2 + 10 x 0,2 / 0,8 = 7,5 minutos de espera media',
    '15 minutos de margen y un autobús cada 20: a tiempo en 15 / 20 = 75% de los viajes',
    'Las medias se suman: 10 + 6 + 30 + 0,5 x 20 + 4 = 60 minutos',
  ],
}
