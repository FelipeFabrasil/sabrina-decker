const API_BASE = import.meta.env.VITE_API_BASE_URL || ''

function authHeaders() {
  const token = localStorage.getItem('sd_token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
      ...(options.headers || {}),
    },
  })

  if (response.status === 204) {
    return null
  }

  const text = await response.text()
  const data = text ? JSON.parse(text) : null

  if (!response.ok) {
    const message = data?.error || data?.message || `Erro ${response.status}`
    const error = new Error(message)
    error.status = response.status
    error.data = data
    throw error
  }

  return data
}

async function downloadBlob(path, fallbackFilename) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      ...authHeaders(),
    },
  })

  if (!response.ok) {
    let message = `Erro ${response.status}`
    try {
      const data = await response.json()
      message = data?.error || data?.message || message
    } catch {
      // non-JSON error body
    }
    const error = new Error(message)
    error.status = response.status
    throw error
  }

  const blob = await response.blob()
  const disposition = response.headers.get('Content-Disposition') || ''
  const match = disposition.match(/filename="?([^"]+)"?/i)
  const filename = match?.[1] || fallbackFilename

  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export const api = {
  login: (username, password) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  authStatus: (username) =>
    request(`/api/auth/status?username=${encodeURIComponent(username)}`),
  setupPassword: (username, inviteCode, password) =>
    request('/api/auth/setup-password', {
      method: 'POST',
      body: JSON.stringify({ username, inviteCode, password }),
    }),
  resetPassword: (username, inviteCode, password) =>
    request('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ username, inviteCode, password }),
    }),
  changePassword: (currentPassword, newPassword) =>
    request('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  health: () => request('/api/health'),
  listServices: () => request('/api/services'),
  downloadPriceCatalog: () =>
    downloadBlob('/api/services/price-catalog.pdf', 'tabela-de-valores.pdf'),
  createService: (body) =>
    request('/api/services', { method: 'POST', body: JSON.stringify(body) }),
  updateService: (id, body) =>
    request(`/api/services/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteService: (id) => request(`/api/services/${id}`, { method: 'DELETE' }),
  listClients: () => request('/api/clients'),
  createClient: (body) =>
    request('/api/clients', { method: 'POST', body: JSON.stringify(body) }),
  updateClient: (id, body) =>
    request(`/api/clients/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteClient: (id) => request(`/api/clients/${id}`, { method: 'DELETE' }),
  listAppointments: () => request('/api/appointments'),
  getAppointment: (id) => request(`/api/appointments/${id}`),
  createAppointment: (body) =>
    request('/api/appointments', { method: 'POST', body: JSON.stringify(body) }),
  createAppointmentsBatch: (body) =>
    request('/api/appointments/batch', { method: 'POST', body: JSON.stringify(body) }),
  sendAgenda: (appointmentIds) =>
    request('/api/appointments/send-agenda', {
      method: 'POST',
      body: JSON.stringify({ appointmentIds }),
    }),
  updateAppointment: (id, body) =>
    request(`/api/appointments/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  checkConflict: (body) =>
    request('/api/appointments/check-conflict', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  cancelAppointment: (id) =>
    request(`/api/appointments/${id}/cancel`, { method: 'POST' }),
  deleteAppointment: (id) =>
    request(`/api/appointments/${id}`, { method: 'DELETE' }),
  sendReminder: (id) =>
    request(`/api/appointments/${id}/send-reminder`, { method: 'POST' }),
  whatsappStatus: () => request('/api/whatsapp/status'),
  whatsappQr: ({ force = false } = {}) =>
    request(`/api/whatsapp/qr${force ? '?force=true' : ''}`),
  whatsappPairingCode: (phone, { force = false } = {}) =>
    request('/api/whatsapp/pairing-code', {
      method: 'POST',
      body: JSON.stringify({ phone, force: Boolean(force) }),
    }),
  whatsappDisconnect: () =>
    request('/api/whatsapp/disconnect', { method: 'POST' }),
  whatsappReconnect: () =>
    request('/api/whatsapp/reconnect', { method: 'POST' }),
}
