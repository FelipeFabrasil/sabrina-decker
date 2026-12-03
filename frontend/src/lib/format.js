const weekdays = [
  'domingo',
  'segunda',
  'terça',
  'quarta',
  'quinta',
  'sexta',
  'sábado',
]

const monthsLong = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

const weekdaysShort = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB']

export function parseLocal(iso) {
  if (!iso) return new Date(NaN)
  if (iso.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(iso)) {
    return new Date(iso)
  }
  return new Date(iso.replace(' ', 'T'))
}

export function toInputDate(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function toInputTime(d) {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function formatMonthYearUpper(d) {
  return `${monthsLong[d.getMonth()].toUpperCase()} ${d.getFullYear()}`
}

export function weekdayShort(d) {
  return weekdaysShort[d.getDay()]
}

export function isSameDay(a, b) {
  return toInputDate(a) === toInputDate(b)
}

export function dayBounds(d) {
  const start = new Date(d)
  start.setHours(0, 0, 0, 0)
  return { start, end: addDays(start, 1) }
}

export function overlapsDay(rangeStart, rangeEnd, day) {
  const { start, end } = dayBounds(day)
  return rangeStart < end && rangeEnd > start
}

export function formatDateLong(d) {
  const wd = weekdays[d.getDay()]
  return `${wd}, ${d.getDate()} de ${monthsLong[d.getMonth()]} de ${d.getFullYear()}`
}

export function formatTime(d) {
  return toInputTime(d)
}

export function formatMoney(value) {
  if (value == null || value === '') return '—'
  return Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function startOfWeek(d) {
  const result = new Date(d)
  const day = result.getDay()
  const diff = day === 0 ? -6 : 1 - day
  result.setDate(result.getDate() + diff)
  result.setHours(0, 0, 0, 0)
  return result
}

export function addDays(d, n) {
  const result = new Date(d)
  result.setDate(result.getDate() + n)
  return result
}

export function formatDateTime(value) {
  if (!value) return '—'
  const d = parseLocal(value)
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function appointmentStatusLabel(status) {
  switch (status) {
    case 'SCHEDULED':
      return 'Agendado'
    case 'CANCELLED':
      return 'Cancelado'
    case 'COMPLETED':
      return 'Concluído'
    default:
      return status
  }
}
