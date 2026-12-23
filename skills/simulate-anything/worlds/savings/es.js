export default {
  lang: 'es',
  title: '¿Me durarán los ahorros hasta encontrar trabajo?',
  pitch: 'Compara tus ahorros con tu búsqueda de empleo, según las respuestas que ya has recibido.',
  domain: 'Vida diaria',
  lever: { say: (v) => `reduce el gasto un ${v}%` },
  outcome: { label: 'Semanas de dinero que quedan al cobrar', unit: 'semanas' },
  params: {
    savings: { label: 'Ahorros que puedes usar', help: 'En cualquier moneda. Usa la misma en todo.' },
    spend: { label: 'Gasto de cada mes', help: 'Alquiler, comida, facturas, préstamos, todo.' },
    income: { label: 'Dinero que aún entra cada mes', help: 'Ayudas, el sueldo de tu pareja, trabajos sueltos.' },
    cut: { label: 'Reducir el gasto', unit: '%' },
    apply: { label: 'Candidaturas por semana' },
    sent: { label: 'Candidaturas enviadas hasta ahora' },
    heard: { label: 'Entrevistas que salieron de ellas' },
    offer: { label: 'Entrevistas que acaban en oferta', unit: '%' },
    wait: { label: 'Semanas desde que te postulas hasta cobrar', help: 'Entrevistas, incorporación y primer día de pago.' },
    shock: { label: 'Probabilidad de un gasto inesperado al mes', unit: '%' },
    bill: { label: 'Un gasto inesperado típico' },
    goal: { label: 'Objetivo: semanas de dinero de sobra', unit: 'semanas' },
  },
  stations: { left: 'Semanas que puedes pagar', lived: 'Semanas pagadas', bills: 'Perdidas en imprevistos', short: 'Semanas sin dinero', spare: 'De sobra' },
  clock: (t) => `Semana ${Math.max(1, Math.ceil(t))}`,
  assumptions: [
    'Cada candidatura tiene la misma probabilidad, según tus respuestas hasta ahora y un punto de partida prudente de 1 entrevista cada 20.',
    'Sigues postulándote al mismo ritmo y aceptas la primera oferta.',
    'Los gastos inesperados llegan al azar, unos pequeños y otros grandes.',
  ],
  missing: ['Pedir prestado, vender cosas o ayuda de la familia', 'Ayudas que tardan en llegar o se acaban', 'Impuestos, intereses y subidas de precios', 'Un mercado laboral que mejora o empeora'],
  verdict: (s) => {
    const n = Math.abs(s.p50)
    const w = n === 1 ? '1 semana' : `${n} semanas`
    const typical = s.p50 > 52 ? 'Lo normal es que tu dinero dure más de un año después de encontrar trabajo.' : s.p50 === 0 ? 'Lo normal es cobrar justo cuando se acaba el dinero.' : s.p50 > 0 ? `Lo normal es cobrar cuando aún queda dinero para ${w}.` : `Lo normal es que el dinero se acabe ${w} antes de cobrar.`
    return `${typical} ${s.chance >= 0.8 ? 'Tienes cierto margen para elegir.' : s.chance >= 0.4 ? 'Puede salir bien o mal, y los pequeños cambios hechos pronto son los que más cuentan.' : 'Conviene buscar apoyo o un trabajo temporal ahora, antes de necesitarlo.'}`
  },
  checks: [
    'Una candidatura por semana con un 5% de probabilidad tarda de media 1 / 0,05 = 20 semanas. Con 8 semanas hasta cobrar, 28',
    'Contratado en la semana 1 y pagado en la 11: 5.200 a 100 por semana dejan 41 semanas',
    'Dinero para 5 semanas y cobro en la semana 11: faltan 6, de la 6 a la 11',
  ],
}
