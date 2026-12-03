import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { Alert, Field } from '../components/ui'
import {
  addDays,
  formatDateLong,
  formatMonthYearUpper,
  isSameDay,
  parseLocal,
  toInputDate,
  weekdayShort,
} from '../lib/format'

const TIME_OPTIONS = Array.from({ length: 28 }, (_, i) => {
  const hour = 7 + Math.floor(i / 2)
  const min = i % 2 === 0 ? '00' : '30'
  return `${String(hour).padStart(2, '0')}:${min}`
})

function buildCalendar(monthStart) {
  const year = monthStart.getFullYear()
  const month = monthStart.getMonth()
  const first = new Date(year, month, 1)
  const startPad = (first.getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells = []
  for (let i = 0; i < startPad; i += 1) {
    cells.push(addDays(first, i - startPad))
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push(new Date(year, month, d))
  }
  while (cells.length % 7 !== 0) {
    const last = cells[cells.length - 1]
    cells.push(addDays(last, 1))
  }
  return cells
}

export default function NewAppointmentPage() {
  const navigate = useNavigate()
  const [search] = useSearchParams()
  const presetDate = search.get('data') || toInputDate(new Date())

  const [clients, setClients] = useState([])
  const [services, setServices] = useState([])
  const [clientId, setClientId] = useState('')
  const [serviceId, setServiceId] = useState('')
  const [date, setDate] = useState(presetDate)
  const [time, setTime] = useState('09:00')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [calMonth, setCalMonth] = useState(() => {
    const d = parseLocal(`${presetDate}T12:00:00`)
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })

  useEffect(() => {
    Promise.all([api.listClients(), api.listServices()])
      .then(([clientList, serviceList]) => {
        setClients(clientList)
        const active = serviceList.filter((s) => s.active)
        setServices(active)
        if (clientList[0]) setClientId(String(clientList[0].id))
        if (active[0]) setServiceId(String(active[0].id))
      })
      .catch((err) => setError(err.message))
  }, [])

  const selectedDate = useMemo(() => parseLocal(`${date}T12:00:00`), [date])
  const calendarCells = useMemo(() => buildCalendar(calMonth), [calMonth])
  const weekdayLabel = weekdayShort(selectedDate)
  const dayNum = selectedDate.getDate()
  const monthShort = formatMonthYearUpper(selectedDate).split(' ')[0].slice(0, 3)

  async function onSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await api.createAppointment({
        clientId: Number(clientId),
        serviceId: Number(serviceId),
        startsAt: `${date}T${time}:00`,
        notes: notes || null,
      })
      navigate(`/agenda?data=${date}`)
    } catch (err) {
      setError(err.message || 'Falha ao salvar')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="form-shell agenda-surface animate-rise">
      <div className="form-shell-top">
        <Link to={`/agenda?data=${date}`} className="close-btn" aria-label="Fechar">
          ×
        </Link>
        <h1>NOVO AGENDAMENTO</h1>
        <span style={{ width: 40 }} />
      </div>

      <form onSubmit={onSubmit} style={{ display: 'grid', gap: 24 }}>
        <Field label="Cliente">
          <div style={{ display: 'flex', gap: 8 }}>
            <select
              className="input"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              required
            >
              <option value="">Selecione…</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.phone}
                </option>
              ))}
            </select>
            <Link to="/clientes" className="btn btn-secondary" style={{ flexShrink: 0 }}>
              + Novo
            </Link>
          </div>
        </Field>

        <Field label="Serviço">
          <select
            className="input"
            value={serviceId}
            onChange={(e) => setServiceId(e.target.value)}
            required
          >
            <option value="">Selecione…</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.durationMinutes} min)
              </option>
            ))}
          </select>
        </Field>

        <div className="datetime-grid">
          <div>
            <p className="muted" style={{ margin: '0 0 8px', fontSize: '0.875rem' }}>
              Data ·{' '}
              <span style={{ fontWeight: 500, color: 'var(--ink)' }}>
                {weekdayLabel}, {dayNum} {monthShort.toLowerCase()}
              </span>
            </p>
            <div className="mini-cal">
              <div className="mini-cal-head">
                <button
                  type="button"
                  aria-label="Mês anterior"
                  onClick={() =>
                    setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))
                  }
                >
                  ◀
                </button>
                <p>{formatMonthYearUpper(calMonth)}</p>
                <button
                  type="button"
                  aria-label="Próximo mês"
                  onClick={() =>
                    setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))
                  }
                >
                  ▶
                </button>
              </div>
              <div className="cal-grid" style={{ marginBottom: 4 }}>
                {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((d, i) => (
                  <span key={`${d}-${i}`} className="dow">
                    {d}
                  </span>
                ))}
              </div>
              <div className="cal-grid" role="grid" aria-label="Calendário">
                {calendarCells.map((cell, i) => {
                  if (!cell) return <span key={`e-${i}`} />
                  const selected = isSameDay(cell, selectedDate)
                  const inMonth = cell.getMonth() === calMonth.getMonth()
                  return (
                    <button
                      key={`${toInputDate(cell)}-${i}`}
                      type="button"
                      role="gridcell"
                      aria-label={formatDateLong(cell)}
                      aria-pressed={selected}
                      className={`cal-day${selected ? ' selected' : ''}${inMonth ? '' : ' muted'}`}
                      onClick={() => setDate(toInputDate(cell))}
                    >
                      {cell.getDate()}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <div>
            <p className="muted" style={{ margin: '0 0 8px', fontSize: '0.875rem' }}>
              Horário · <span style={{ fontWeight: 500, color: 'var(--ink)' }}>{time}</span>
            </p>
            <label style={{ display: 'block', marginBottom: 8 }}>
              <span className="sr-only">Horário exato</span>
              <input
                className="input"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
              />
            </label>
            <div className="time-list" role="listbox" aria-label="Atalhos de horário">
              {TIME_OPTIONS.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="option"
                  aria-selected={t === time}
                  className={`time-option${t === time ? ' selected' : ''}`}
                  onClick={() => setTime(t)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>

        <Field label="Observações">
          <textarea
            className="input"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Anotações para o atendimento…"
          />
        </Field>

        {clients.length === 0 ? (
          <Alert tone="warn">Cadastre um cliente antes de agendar.</Alert>
        ) : null}
        {error ? <Alert tone="error">{error}</Alert> : null}

        <button type="submit" className="btn btn-primary btn-pill" disabled={saving || !clients.length}>
          {saving ? 'SALVANDO…' : 'CRIAR AGENDAMENTO'}
        </button>
      </form>
    </div>
  )
}
