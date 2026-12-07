import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { Alert, Button, Field } from '../components/ui'
import {
  buildMonthCells,
  formatDateLong,
  formatMonthYearUpper,
  formatTime,
  isSameDay,
  parseLocal,
  toInputDate,
  toInputTime,
  weekdayShort,
} from '../lib/format'

const TIME_OPTIONS = Array.from({ length: 28 }, (_, i) => {
  const hour = 7 + Math.floor(i / 2)
  const min = i % 2 === 0 ? '00' : '30'
  return `${String(hour).padStart(2, '0')}:${min}`
})

export default function AppointmentFormPage() {
  const navigate = useNavigate()
  const { id } = useParams()
  const isEdit = Boolean(id)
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
  const [info, setInfo] = useState('')
  const [conflictWarn, setConflictWarn] = useState('')
  const [previewEnd, setPreviewEnd] = useState('')
  const [saving, setSaving] = useState(false)
  const [sendingReminder, setSendingReminder] = useState(false)
  const [status, setStatus] = useState('SCHEDULED')
  const [reminderSentAt, setReminderSentAt] = useState(null)
  const [loadingEdit, setLoadingEdit] = useState(isEdit)
  const [calMonth, setCalMonth] = useState(() => {
    const d = parseLocal(`${presetDate}T12:00:00`)
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [clientList, serviceList] = await Promise.all([
          api.listClients(),
          api.listServices(),
        ])
        if (cancelled) return
        setClients(clientList)
        const active = serviceList.filter((s) => s.active)
        setServices(active)

        if (isEdit) {
          const appt = await api.getAppointment(id)
          if (cancelled) return
          setClientId(String(appt.clientId))
          setServiceId(String(appt.serviceId))
          const start = parseLocal(appt.startsAt)
          setDate(toInputDate(start))
          setTime(toInputTime(start))
          setNotes(appt.notes || '')
          setStatus(appt.status || 'SCHEDULED')
          setReminderSentAt(appt.reminderSentAt || null)
          setCalMonth(new Date(start.getFullYear(), start.getMonth(), 1))
          if (appt.status === 'CANCELLED') {
            setError('Este agendamento está cancelado e não pode ser editado.')
          }
        } else {
          if (clientList[0]) setClientId(String(clientList[0].id))
          if (active[0]) setServiceId(String(active[0].id))
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Falha ao carregar')
      } finally {
        if (!cancelled) setLoadingEdit(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [id, isEdit])

  const selectedDate = useMemo(() => parseLocal(`${date}T12:00:00`), [date])
  const calendarCells = useMemo(() => buildMonthCells(calMonth), [calMonth])
  const weekdayLabel = weekdayShort(selectedDate)
  const dayNum = selectedDate.getDate()
  const monthShort = formatMonthYearUpper(selectedDate).split(' ')[0].slice(0, 3)
  const selectedService = services.find((s) => String(s.id) === String(serviceId))

  useEffect(() => {
    if (!serviceId || !date || !time) {
      setConflictWarn('')
      setPreviewEnd('')
      return
    }
    let cancelled = false
    const handle = setTimeout(async () => {
      try {
        const result = await api.checkConflict({
          serviceId: Number(serviceId),
          startsAt: `${date}T${time}:00`,
          excludeId: isEdit ? Number(id) : null,
        })
        if (cancelled) return
        setPreviewEnd(formatTime(parseLocal(result.endsAt)))
        setConflictWarn(result.conflict ? result.message : '')
      } catch {
        if (!cancelled) {
          setConflictWarn('')
          if (selectedService) {
            const start = parseLocal(`${date}T${time}:00`)
            const end = new Date(start.getTime() + selectedService.durationMinutes * 60000)
            setPreviewEnd(formatTime(end))
          }
        }
      }
    }, 280)
    return () => {
      cancelled = true
      clearTimeout(handle)
    }
  }, [serviceId, date, time, id, isEdit, selectedService])

  async function onSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setInfo('')
    try {
      const body = {
        clientId: Number(clientId),
        serviceId: Number(serviceId),
        startsAt: `${date}T${time}:00`,
        notes: notes || null,
      }
      if (isEdit) {
        await api.updateAppointment(id, body)
      } else {
        await api.createAppointment(body)
      }
      navigate(`/agenda?data=${date}`)
    } catch (err) {
      setError(err.message || 'Falha ao salvar')
      if (err.status === 409) {
        setConflictWarn(err.message)
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleReminder() {
    if (!isEdit) return
    setSendingReminder(true)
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
      if (result.sent) {
        setReminderSentAt(new Date().toISOString())
      }
    } catch (err) {
      setError(err.message || 'Falha ao enviar lembrete')
    } finally {
      setSendingReminder(false)
    }
  }

  if (loadingEdit) {
    return (
      <div className="form-shell agenda-surface animate-fade">
        <p className="muted">Carregando agendamento…</p>
      </div>
    )
  }

  return (
    <div className="form-shell agenda-surface animate-rise">
      <div className="form-shell-top">
        <Link to={`/agenda?data=${date}`} className="close-btn" aria-label="Fechar">
          ×
        </Link>
        <h1>{isEdit ? 'EDITAR AGENDAMENTO' : 'NOVO AGENDAMENTO'}</h1>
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

        <Field
          label="Serviço"
          hint={
            selectedService
              ? `Duração: ${selectedService.durationMinutes} min${previewEnd ? ` · termina às ${previewEnd}` : ''}`
              : undefined
          }
        >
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
              {previewEnd ? (
                <span style={{ marginLeft: 6 }}>
                  → <span style={{ fontWeight: 500, color: 'var(--ink)' }}>{previewEnd}</span>
                </span>
              ) : null}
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
                  onClick={(e) => {
                    setTime(t)
                    e.currentTarget.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>

        {conflictWarn ? (
          <Alert tone="error">
            {conflictWarn}
            <div style={{ marginTop: 6, fontSize: '0.85rem' }}>
              Escolha outro horário. O servidor também bloqueia conflitos.
            </div>
          </Alert>
        ) : null}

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
        {info ? <Alert tone="ok">{info}</Alert> : null}
        {error && error !== conflictWarn ? <Alert tone="error">{error}</Alert> : null}

        {isEdit && status === 'SCHEDULED' ? (
          <div className="page-actions" style={{ justifyContent: 'flex-start' }}>
            <Button
              type="button"
              variant="secondary"
              onClick={handleReminder}
              disabled={sendingReminder}
            >
              {sendingReminder ? 'Enviando…' : 'Enviar lembrete'}
            </Button>
            <span className="muted" style={{ fontSize: '0.85rem', alignSelf: 'center' }}>
              {reminderSentAt ? 'Lembrete: enviado' : 'Lembrete: —'}
            </span>
          </div>
        ) : null}

        <button
          type="submit"
          className="btn btn-primary btn-pill"
          disabled={saving || !clients.length || Boolean(conflictWarn) || status === 'CANCELLED'}
        >
          {saving ? 'SALVANDO…' : isEdit ? 'SALVAR ALTERAÇÕES' : 'CRIAR AGENDAMENTO'}
        </button>
      </form>
    </div>
  )
}
