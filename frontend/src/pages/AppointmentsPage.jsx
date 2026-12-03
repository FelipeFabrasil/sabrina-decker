import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { Alert, Button, ButtonLink, EmptyState, SkeletonList, StatusPill } from '../components/ui'
import {
  addDays,
  appointmentStatusLabel,
  formatMonthYearUpper,
  formatTime,
  isSameDay,
  overlapsDay,
  parseLocal,
  startOfWeek,
  toInputDate,
  weekdayShort,
} from '../lib/format'

function cardTone(status, index) {
  if (status === 'COMPLETED') return 'completed'
  if (status === 'CANCELLED') return 'cancelled'
  return ['tone-a', 'tone-b', 'tone-c', 'tone-d'][index % 4]
}

export default function AppointmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const vista = searchParams.get('vista') === 'semana' ? 'semana' : 'dia'
  const dateParam = searchParams.get('data')
  const current = dateParam ? parseLocal(`${dateParam}T12:00:00`) : new Date()
  const today = useMemo(() => new Date(), [])

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  const weekStart = useMemo(() => startOfWeek(current), [dateParam]) // eslint-disable-line react-hooks/exhaustive-deps
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  )

  function setDate(d, nextVista = vista) {
    const q = new URLSearchParams()
    q.set('data', toInputDate(d))
    if (nextVista === 'semana') q.set('vista', 'semana')
    setSearchParams(q)
  }

  async function load() {
    setLoading(true)
    setError('')
    try {
      setItems(await api.listAppointments())
    } catch (err) {
      setError(err.message || 'Não foi possível carregar a agenda')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const countsByDay = useMemo(() => {
    const map = {}
    for (const day of weekDays) {
      const key = toInputDate(day)
      let n = 0
      for (const a of items) {
        if (a.status === 'CANCELLED') continue
        if (overlapsDay(parseLocal(a.startsAt), parseLocal(a.endsAt), day)) n += 1
      }
      if (n > 0) map[key] = n
    }
    return map
  }, [items, weekDays])

  const dayLabel = isSameDay(current, today) ? 'HOJE' : weekdayShort(current)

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

  const dayItems = items
    .filter((a) => overlapsDay(parseLocal(a.startsAt), parseLocal(a.endsAt), current))
    .sort((a, b) => parseLocal(a.startsAt) - parseLocal(b.startsAt))

  return (
    <div className="agenda-surface animate-fade" style={{ paddingBottom: 96 }}>
      <header className="agenda-toolbar">
        <div>
          <p className="eyebrow">{formatMonthYearUpper(current)}</p>
          <h1 className="font-display">{dayLabel}</h1>
          <p className="muted">Sabrina Decker · agenda</p>
        </div>
        <div className="page-actions">
          <Button
            variant="secondary"
            aria-label="Semana anterior"
            onClick={() => setDate(addDays(weekStart, -7))}
          >
            ◀
          </Button>
          <Button variant="secondary" onClick={() => setDate(new Date())}>
            Hoje
          </Button>
          <Button
            variant="secondary"
            aria-label="Próxima semana"
            onClick={() => setDate(addDays(weekStart, 7))}
          >
            ▶
          </Button>
          <Button
            variant={vista === 'dia' ? 'primary' : 'secondary'}
            onClick={() => setDate(current, 'dia')}
          >
            Dia
          </Button>
          <Button
            variant={vista === 'semana' ? 'primary' : 'secondary'}
            onClick={() => setDate(current, 'semana')}
          >
            Semana
          </Button>
        </div>
      </header>

      <div className="week-strip">
        {weekDays.map((day) => {
          const key = toInputDate(day)
          const selected = isSameDay(day, current)
          const count = countsByDay[key] || 0
          return (
            <button
              key={key}
              type="button"
              className={`day-chip${selected ? ' selected' : ''}`}
              aria-pressed={selected}
              onClick={() => setDate(day, 'dia')}
            >
              <span className="wd">{weekdayShort(day)}</span>
              <span className="dn">{day.getDate()}</span>
              <span className="dots">
                {count > 0
                  ? Array.from({ length: Math.min(count, 3) }).map((_, i) => (
                      <span key={i} className="dot" />
                    ))
                  : null}
              </span>
            </button>
          )
        })}
      </div>

      {info ? <Alert tone="ok">{info}</Alert> : null}
      {error ? (
        <Alert tone="error">
          {error}{' '}
          <button type="button" className="btn btn-ghost" onClick={load}>
            Tentar de novo
          </button>
        </Alert>
      ) : null}
      {loading ? <SkeletonList /> : null}

      {!loading && !error && vista === 'dia' ? (
        dayItems.length === 0 ? (
          <EmptyState
            message="Nenhum horário neste dia"
            action={<ButtonLink href={`/agenda/novo?data=${toInputDate(current)}`}>Novo agendamento</ButtonLink>}
          />
        ) : (
          <>
            <ul className="timeline">
              {dayItems.map((item, index) => {
                const start = parseLocal(item.startsAt)
                const end = parseLocal(item.endsAt)
                const tone = cardTone(item.status, index)
                return (
                  <li key={item.id} className="timeline-item animate-rise">
                    <span className="timeline-marker">
                      <span className="inner" />
                    </span>
                    <div className={`appt-card ${tone}`}>
                      <div className="appt-card-top">
                        <div>
                          <strong>{item.clientName}</strong>
                          <div className="meta">
                            {item.serviceName}
                            <span style={{ margin: '0 6px', opacity: 0.6 }}>·</span>
                            {formatTime(start)} – {formatTime(end)}
                          </div>
                        </div>
                        <span className="time">{formatTime(start)}</span>
                      </div>
                      <div className="appt-card-actions">
                        <StatusPill status={item.status} />
                        <span className="muted" style={{ fontSize: '0.85rem' }}>
                          {item.reminderSentAt
                            ? `Lembrete: enviado`
                            : `Lembrete: —`}
                        </span>
                        {item.status === 'SCHEDULED' ? (
                          <>
                            <Button variant="secondary" onClick={() => handleReminder(item.id)}>
                              Enviar lembrete
                            </Button>
                            <Button variant="danger" onClick={() => handleCancel(item.id)}>
                              Cancelar
                            </Button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
            <p
              className="muted"
              style={{ marginTop: 32, textAlign: 'center', fontSize: '0.875rem', fontWeight: 500 }}
            >
              Fim da agenda deste dia
            </p>
          </>
        )
      ) : null}

      {!loading && !error && vista === 'semana' ? (
        <div className="week-board">
          {weekDays.map((day) => {
            const key = toInputDate(day)
            const appts = items
              .filter((a) => overlapsDay(parseLocal(a.startsAt), parseLocal(a.endsAt), day))
              .sort((a, b) => parseLocal(a.startsAt) - parseLocal(b.startsAt))
            return (
              <div key={key} className="week-col">
                <div className="week-col-head">
                  <button type="button" onClick={() => setDate(day, 'dia')}>
                    {weekdayShort(day)} {day.getDate()}
                  </button>
                  <Link to={`/agenda/novo?data=${key}`} style={{ color: 'var(--accent)', fontWeight: 500 }}>
                    +
                  </Link>
                </div>
                {appts.length === 0 ? <p className="muted">—</p> : null}
                {appts.map((a, i) => (
                  <button
                    key={a.id}
                    type="button"
                    className={`week-chip ${['tone-a', 'tone-b', 'tone-c'][i % 3]}`}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      border: 'none',
                      cursor: 'pointer',
                      background:
                        i % 3 === 2
                          ? 'var(--accent)'
                          : i % 3 === 0
                            ? 'var(--sage-soft)'
                            : 'var(--accent-soft)',
                      color: i % 3 === 2 ? '#fff' : 'var(--ink)',
                    }}
                    onClick={() => setDate(day, 'dia')}
                    title={`${appointmentStatusLabel(a.status)} · ${a.clientName}`}
                  >
                    {formatTime(parseLocal(a.startsAt))} {a.clientName.split(' ')[0]}
                  </button>
                ))}
              </div>
            )
          })}
        </div>
      ) : null}

      <Link
        to={`/agenda/novo?data=${toInputDate(current)}`}
        className="agenda-fab"
        aria-label="Novo agendamento"
      >
        +
      </Link>
    </div>
  )
}
