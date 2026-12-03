import { useEffect, useState } from 'react'
import { api } from '../api'

const emptyForm = {
  clientId: '',
  serviceId: '',
  startsAt: '',
  notes: '',
}

function statusLabel(status) {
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

function formatDateTime(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function AppointmentsPage() {
  const [items, setItems] = useState([])
  const [clients, setClients] = useState([])
  const [services, setServices] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [appointments, clientList, serviceList] = await Promise.all([
        api.listAppointments(),
        api.listClients(),
        api.listServices(),
      ])
      setItems(appointments)
      setClients(clientList)
      setServices(serviceList.filter((s) => s.active))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setInfo('')
    try {
      await api.createAppointment({
        clientId: Number(form.clientId),
        serviceId: Number(form.serviceId),
        startsAt: form.startsAt.length === 16 ? `${form.startsAt}:00` : form.startsAt,
        notes: form.notes || null,
      })
      setForm(emptyForm)
      setInfo('Agendamento criado.')
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleCancel(id) {
    if (!window.confirm('Cancelar este agendamento?')) return
    setError('')
    setInfo('')
    try {
      await api.cancelAppointment(id)
      setInfo('Agendamento cancelado.')
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleReminder(id) {
    setError('')
    setInfo('')
    try {
      const result = await api.sendReminder(id)
      setInfo(
        result.mode === 'stub'
          ? `Stub OK: ${result.detail}`
          : result.sent
            ? `Lembrete enviado (${result.mode}).`
            : `Falha no envio: ${result.detail}`,
      )
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <>
      <section className="panel">
        <h2>Novo agendamento</h2>
        <form onSubmit={handleSubmit}>
          <div className="grid-form">
            <label>
              Cliente
              <select
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                required
              >
                <option value="">Selecione…</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Serviço
              <select
                value={form.serviceId}
                onChange={(e) => setForm({ ...form, serviceId: e.target.value })}
                required
              >
                <option value="">Selecione…</option>
                {services.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name} ({service.durationMinutes} min)
                  </option>
                ))}
              </select>
            </label>
            <label>
              Data e hora
              <input
                type="datetime-local"
                value={form.startsAt}
                onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                required
              />
            </label>
          </div>
          <label>
            Observações
            <textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </label>
          <div className="actions" style={{ marginTop: 12 }}>
            <button type="submit">Agendar</button>
          </div>
        </form>
        {clients.length === 0 ? (
          <p className="muted">Cadastre um cliente antes de agendar.</p>
        ) : null}
        {error ? <p className="error">{error}</p> : null}
        {info ? <p className="muted">{info}</p> : null}
      </section>

      <section className="panel">
        <h2>Agenda</h2>
        {loading ? <p className="muted">Carregando…</p> : null}
        <table>
          <thead>
            <tr>
              <th>Quando</th>
              <th>Cliente</th>
              <th>Serviço</th>
              <th>Status</th>
              <th>Lembrete</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>{formatDateTime(item.startsAt)}</strong>
                  <div className="muted">até {formatDateTime(item.endsAt)}</div>
                </td>
                <td>
                  {item.clientName}
                  <div className="muted">{item.clientPhone}</div>
                </td>
                <td>{item.serviceName}</td>
                <td>
                  <span className={`badge ${item.status.toLowerCase()}`}>
                    {statusLabel(item.status)}
                  </span>
                </td>
                <td>
                  {item.reminderSentAt
                    ? formatDateTime(item.reminderSentAt)
                    : '—'}
                </td>
                <td>
                  <div className="actions">
                    {item.status === 'SCHEDULED' ? (
                      <>
                        <button type="button" className="secondary" onClick={() => handleReminder(item.id)}>
                          Enviar lembrete
                        </button>
                        <button type="button" className="danger" onClick={() => handleCancel(item.id)}>
                          Cancelar
                        </button>
                      </>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && items.length === 0 ? (
          <p className="muted">Nenhum agendamento ainda.</p>
        ) : null}
      </section>
    </>
  )
}
