// Plans people keep and come back to. They live in this browser and are never sent anywhere.
const SHELF = 'simulate-anything:plans'
const MOST_READINGS = 60

/** Every kept plan, newest first. A damaged or blocked store counts as empty. */
export function loadPlans(store) {
  try {
    const list = JSON.parse(store.getItem(SHELF))
    return Array.isArray(list) ? list.filter((x) => typeof x?.id === 'string' && typeof x.world === 'string' && typeof x.name === 'string' && x.settings && typeof x.settings === 'object' && Array.isArray(x.examples) && Array.isArray(x.log) && x.log.length && x.log.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r?.day) && Number.isFinite(r.chance))) : []
  } catch { return [] }
}
const write = (store, list) => { try { store.setItem(SHELF, JSON.stringify(list)); return true } catch { return false } }

/** Adds or updates one plan and notes the answer for that day. Returns false when the browser will not keep it. */
export function keepPlan(store, { day, chance, ...plan }) {
  const list = loadPlans(store) // read again: another tab may have changed it
  const log = [...(list.find((x) => x.id === plan.id)?.log ?? []).filter((r) => r.day !== day), { day, chance }].slice(-MOST_READINGS)
  return write(store, [{ ...plan, log }, ...list.filter((x) => x.id !== plan.id)])
}
export const dropPlan = (store, id) => write(store, loadPlans(store).filter((x) => x.id !== id))

export const dayOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** A repeating calendar event (RFC 5545), first due in a week or a month. */
export function reminder({ id, name, link, every, now }) {
  const due = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (every === 'WEEKLY' ? 7 : 0))
  // Not every month has a 29th, and a calendar skips the ones that do not.
  if (every === 'MONTHLY') due.setMonth(due.getMonth() + 1, Math.min(28, now.getDate()))
  const safe = (s) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')
  const bytes = new TextEncoder()
  const fold = (line) => {
    let [out, room] = ['', 75]
    for (const c of line) {
      const size = bytes.encode(c).length
      if (size > room) { out += '\r\n '; room = 74 }
      out += c
      room -= size
    }
    return out
  }
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//simulate-anything//EN', 'BEGIN:VEVENT', `UID:${id}@simulate-anything`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART:${dayOf(due).replaceAll('-', '')}T090000`, 'DURATION:PT10M', `RRULE:FREQ=${every}`, `SUMMARY:${safe(name)}`, `DESCRIPTION:${safe(link)}`, `URL:${link}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${safe(name)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].map(fold).join('\r\n')
}
