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

export const api = {
  login: (email, password) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  health: () => request('/api/health'),
  listServices: () => request('/api/services'),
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
  updateAppointment: (id, body) =>
    request(`/api/appointments/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  checkConflict: (body) =>
    request('/api/appointments/check-conflict', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  cancelAppointment: (id) =>
    request(`/api/appointments/${id}/cancel`, { method: 'POST' }),
  sendReminder: (id) =>
    request(`/api/appointments/${id}/send-reminder`, { method: 'POST' }),
}
