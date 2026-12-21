/** Main areas — home cards and header context. */
export const mainNav = [
  {
    href: '/agenda',
    label: 'Agenda',
    description: 'Calendário, dia, semana e mês',
  },
  {
    href: '/clientes',
    label: 'Clientes',
    description: 'Cadastro, WhatsApp e importar contatos',
  },
  {
    href: '/servicos',
    label: 'Serviços',
    description: 'Catálogo, duração e preço',
  },
  {
    href: '/whatsapp',
    label: 'WhatsApp',
    description: 'Conectar número e ver status',
  },
]

const AGENDA_EDIT_PATH = /^\/agenda\/[^/]+\/editar$/

export function isAgendaFormPath(pathname) {
  return pathname === '/agenda/novo' || AGENDA_EDIT_PATH.test(pathname)
}

/** Keep the day (and week/month view) the owner was looking at. */
export function agendaReturnPath(search = '') {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const q = new URLSearchParams()
  const data = params.get('data')
  const vista = params.get('vista')
  if (data) q.set('data', data)
  if (vista === 'semana' || vista === 'mes') q.set('vista', vista)
  const qs = q.toString()
  return qs ? `/agenda?${qs}` : '/agenda'
}

export function agendaEditPath(id, { data, vista } = {}) {
  const q = new URLSearchParams()
  if (data) q.set('data', data)
  if (vista === 'semana' || vista === 'mes') q.set('vista', vista)
  const qs = q.toString()
  return qs ? `/agenda/${id}/editar?${qs}` : `/agenda/${id}/editar`
}

export const CLIENTS_IMPORT_PARAM = 'importar'

/** Import panel is a step inside Clientes, not a separate page. */
export function isClientsImportOpen(pathname, search = '') {
  if (pathname !== '/clientes') return false
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  return params.get(CLIENTS_IMPORT_PARAM) === '1'
}

/**
 * Voltar from an appointment form returns to the agenda.
 * Voltar from the WhatsApp import panel stays on Clientes.
 * Other inner pages go home.
 */
export function backHrefFor(pathname, search = '') {
  if (isAgendaFormPath(pathname)) return agendaReturnPath(search)
  if (isClientsImportOpen(pathname, search)) return '/clientes'
  return '/'
}
