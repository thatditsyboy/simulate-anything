export default {
  lang: 'es',
  title: '¿A cuánta gente debo invitar?',
  pitch: 'Para bodas, encuentros y eventos gratuitos: llena la sala sin quedarte sin sitio.',
  domain: 'Vida diaria',
  lever: { say: (v) => `invita a ${v}` },
  outcome: { label: 'Personas que vienen', unit: 'personas' },
  params: {
    invited: { label: 'Personas invitadas' },
    yes: { label: 'Dicen que sí', unit: '%' },
    show: { label: 'De ellas, vienen de verdad', unit: '%', help: 'En los eventos gratuitos suele faltar entre el 25% y el 50% de quienes dijeron que sí. Usa tus propios eventos si puedes.' },
    extra: { label: 'Traen a otra persona', unit: '%' },
    swing: { label: 'Cuánto varía la asistencia', unit: 'puntos', help: 'La lluvia, el tráfico o un gran partido afectan a todos a la vez. Usa 0 si no hay nada así.' },
    seats: { label: 'Sitios o comidas que tienes' },
  },
  stations: { invited: 'Invitados', yes: 'Dijeron que sí', came: 'Tienen sitio', over: 'Sin sitio', home: 'No vienen' },
  clock: (t) => ['Invitaciones enviadas', 'Llegan las respuestas', 'El día del evento', 'Ya han llegado todos'][Math.min(3, Math.floor(t))],
  assumptions: [
    'Cada persona decide por su cuenta, salvo la variación, que afecta a todos a la vez.',
    'Nadie viene sin haber dicho que sí, a menos que lo traiga un invitado.',
    'Cada invitado trae como mucho a una persona más.',
  ],
  missing: ['Familias que vienen o faltan en grupo', 'Recordatorios, que pueden subir la asistencia', 'Gente que llega tarde o se va pronto'],
  verdict: (s, p) => {
    const empty = p.seats - s.p10
    return `Espera entre ${s.p10} y ${s.p90} personas. ${s.chance >= 0.85 ? `Deberían caber todas${empty > p.seats * 0.3 ? `, pero podrían quedar hasta ${empty} sitios vacíos` : ''}.` : s.chance >= 0.5 ? 'Probablemente quepan todas. Ten un plan por si vienen algunas más.' : 'Probablemente te falten sitios.'}`
  },
  checks: [
    '1.000 invitados, la mitad dice que sí, viene el 80% y 1 de cada 4 trae a alguien: 1.000 x 0,5 x 0,8 x 1,25 = 500',
    'Binomial exacta: 100 confirmados al 90% caben en 92 sitios el 79,4% de las veces',
  ],
}
