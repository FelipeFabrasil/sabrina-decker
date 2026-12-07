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

let slotKeySeq = 1
function newSlot(preset = {}) {
  return {
    key: `slot-${slotKeySeq++}`,
    serviceId: preset.serviceId || '',
    date: preset.date || toInputDate(new Date()),
    time: preset.time || '09:00',
    conflictWarn: '',
    previewEnd: '',
  }
}

function slotStartsAt(slot) {
  return `${slot.date}T${slot.time}:00`
}

function slotsOverlapLocal(a, b, durationA, durationB) {
  const startA = parseLocal(slotStartsAt(a)).getTime()
  const endA = startA + durationA * 60000
  const startB = parseLocal(slotStartsAt(b)).getTime()
  const endB = startB + durationB * 60000
  return startA < endB && endA > startB
}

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
  const [slots, setSlots] = useState(() => [newSlot({ date: presetDate, time: '15:00' })])
  const [activeSlotKey, setActiveSlotKey] = useState(null)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [conflictWarn, setConflictWarn] = useState('')
  const [previewEnd, setPreviewEnd] = useState('')
  const [saving, setSaving] = useState(false)
  const [sendingReminder, setSendingReminder] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [deleting, setDeleting] = useState(false)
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
          const defaultServiceId = active[0] ? String(active[0].id) : ''
          if (active[0]) setServiceId(defaultServiceId)
          setSlots((prev) => {
            const next = prev.map((s) => ({
              ...s,
              serviceId: s.serviceId || defaultServiceId,
            }))
            setActiveSlotKey(next[0]?.key || null)
            return next
          })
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

  const activeSlot = useMemo(() => {
    if (isEdit) return null
    return slots.find((s) => s.key === activeSlotKey) || slots[0] || null
  }, [isEdit, slots, activeSlotKey])

  const editorDate = isEdit ? date : activeSlot?.date || date
  const editorTime = isEdit ? time : activeSlot?.time || time
  const editorServiceId = isEdit ? serviceId : activeSlot?.serviceId || serviceId

  const selectedDate = useMemo(() => parseLocal(`${editorDate}T12:00:00`), [editorDate])
  const calendarCells = useMemo(() => buildMonthCells(calMonth), [calMonth])
  const weekdayLabel = weekdayShort(selectedDate)
  const dayNum = selectedDate.getDate()
  const monthShort = formatMonthYearUpper(selectedDate).split(' ')[0].slice(0, 3)
  const selectedService = services.find((s) => String(s.id) === String(editorServiceId))

  function updateActiveSlot(patch) {
    if (!activeSlot) return
    setSlots((prev) =>
      prev.map((s) => (s.key === activeSlot.key ? { ...s, ...patch } : s)),
    )
  }

  function setEditorDate(next) {
    if (isEdit) {
      setDate(next)
    } else {
      updateActiveSlot({ date: next })
    }
  }

  function setEditorTime(next) {
    if (isEdit) {
      setTime(next)
    } else {
      updateActiveSlot({ time: next })
    }
  }

  function setEditorServiceId(next) {
    if (isEdit) {
      setServiceId(next)
    } else {
      updateActiveSlot({ serviceId: next })
    }
  }

  // Snapshot of sibling slots for intra-batch conflict (avoids effect ↔ setSlots loop).
  const siblingSlotsKey = useMemo(
    () =>
      slots
        .filter((s) => s.key !== activeSlot?.key)
        .map((s) => `${s.key}:${s.serviceId}:${s.date}:${s.time}`)
        .join('|'),
    [slots, activeSlot?.key],
  )

  useEffect(() => {
    if (!editorServiceId || !editorDate || !editorTime) {
      if (isEdit) {
        setConflictWarn('')
        setPreviewEnd('')
      }
      return
    }
    let cancelled = false
    const handle = setTimeout(async () => {
      try {
        const result = await api.checkConflict({
          serviceId: Number(editorServiceId),
          startsAt: `${editorDate}T${editorTime}:00`,
          excludeId: isEdit ? Number(id) : null,
        })
        if (cancelled) return

        let warn = result.conflict ? result.message : ''
        const endLabel = formatTime(parseLocal(result.endsAt))

        if (!isEdit && activeSlot) {
          const duration =
            services.find((s) => String(s.id) === String(editorServiceId))?.durationMinutes ||
            result.durationMinutes ||
            60
          for (const other of slots) {
            if (other.key === activeSlot.key) continue
            if (!other.serviceId || !other.date || !other.time) continue
            const otherDuration =
              services.find((s) => String(s.id) === String(other.serviceId))?.durationMinutes ||
              duration
            if (
              slotsOverlapLocal(
                { date: editorDate, time: editorTime },
                other,
                duration,
                otherDuration,
              )
            ) {
              warn = `Conflito com outro horário deste lote (${other.date} ${other.time}).`
              break
            }
          }
          setSlots((prev) =>
            prev.map((s) =>
              s.key === activeSlot.key
                ? s.conflictWarn === warn && s.previewEnd === endLabel
                  ? s
                  : { ...s, conflictWarn: warn, previewEnd: endLabel }
                : s,
            ),
          )
        } else {
          setPreviewEnd(endLabel)
          setConflictWarn(warn)
        }
      } catch {
        if (!cancelled) {
          if (selectedService) {
            const start = parseLocal(`${editorDate}T${editorTime}:00`)
            const end = new Date(start.getTime() + selectedService.durationMinutes * 60000)
            const endLabel = formatTime(end)
            if (isEdit) {
              setConflictWarn('')
              setPreviewEnd(endLabel)
            } else if (activeSlot) {
              setSlots((prev) =>
                prev.map((s) =>
                  s.key === activeSlot.key
                    ? s.conflictWarn === '' && s.previewEnd === endLabel
                      ? s
                      : { ...s, conflictWarn: '', previewEnd: endLabel }
                    : s,
                ),
              )
            }
          }
        }
      }
    }, 280)
    return () => {
      cancelled = true
      clearTimeout(handle)
    }
    // siblingSlotsKey stands in for other slots' date/time/service
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    editorServiceId,
    editorDate,
    editorTime,
    id,
    isEdit,
    selectedService,
    activeSlot?.key,
    siblingSlotsKey,
    services,
  ])

  const anySlotConflict = !isEdit && slots.some((s) => Boolean(s.conflictWarn))
  const createDisabled =
    saving ||
    !clients.length ||
    anySlotConflict ||
    slots.some((s) => !s.serviceId || !s.date || !s.time)

  async function onSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setInfo('')
    try {
      if (isEdit) {
        const body = {
          clientId: Number(clientId),
          serviceId: Number(serviceId),
          startsAt: `${date}T${time}:00`,
          notes: notes || null,
        }
        await api.updateAppointment(id, body)
        navigate(`/agenda?data=${date}`)
        return
      }

      const body = {
        clientId: Number(clientId),
        notes: notes || null,
        sendConfirmation: true,
        slots: slots.map((s) => ({
          serviceId: Number(s.serviceId),
          startsAt: slotStartsAt(s),
          notes: null,
        })),
      }
      const result = await api.createAppointmentsBatch(body)
      const firstDate = slots[0]?.date || presetDate
      const confirmation = result.confirmation
      if (confirmation?.mode === 'stub') {
        // Brief feedback before redirect is skipped — navigate with state via query is noisy.
        // Keep flow simple: go to agenda; confirmation already stubbed server-side.
      }
      navigate(`/agenda?data=${firstDate}`, {
        state: {
          batchInfo:
            confirmation?.mode === 'stub'
              ? `Lote criado (${result.appointments?.length || slots.length}). WhatsApp em stub.`
              : confirmation?.sent
                ? `Lote criado e confirmação WhatsApp enviada (${result.appointments?.length || slots.length} horários).`
                : `Lote criado (${result.appointments?.length || slots.length}). Confirmação WhatsApp: ${confirmation?.detail || 'não enviada'}.`,
        },
      })
    } catch (err) {
      setError(err.message || 'Falha ao salvar')
      if (err.status === 409) {
        if (isEdit) setConflictWarn(err.message)
        else if (activeSlot) {
          setSlots((prev) =>
            prev.map((s) =>
              s.key === activeSlot.key ? { ...s, conflictWarn: err.message } : s,
            ),
          )
        }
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

  async function handleCancel() {
    if (!isEdit || status !== 'SCHEDULED') return
    if (
      !window.confirm(
        'Cancelar este agendamento? Ele permanece na agenda como histórico da cliente (status Cancelado).',
      )
    ) {
      return
    }
    setCancelling(true)
    setError('')
    setInfo('')
    try {
      await api.cancelAppointment(id)
      navigate(`/agenda?data=${date}`, {
        state: {
          batchInfo: 'Agendamento cancelado. Continua visível na agenda como histórico.',
        },
      })
    } catch (err) {
      setError(err.message || 'Falha ao cancelar agendamento')
    } finally {
      setCancelling(false)
    }
  }

  async function handleDelete() {
    if (!isEdit) return
    if (
      !window.confirm(
        'Excluir este agendamento permanentemente? Ele sai da agenda e não aparece mais.',
      )
    ) {
      return
    }
    setDeleting(true)
    setError('')
    setInfo('')
    try {
      await api.deleteAppointment(id)
      navigate(`/agenda?data=${date}`, {
        state: { batchInfo: 'Agendamento excluído.' },
      })
    } catch (err) {
      setError(err.message || 'Falha ao excluir agendamento')
    } finally {
      setDeleting(false)
    }
  }

  function addSlot() {
    const baseService =
      activeSlot?.serviceId || slots[0]?.serviceId || (services[0] ? String(services[0].id) : '')
    const next = newSlot({
      serviceId: baseService,
      date: activeSlot?.date || presetDate,
      time: '10:00',
    })
    setSlots((prev) => [...prev, next])
    setActiveSlotKey(next.key)
    const d = parseLocal(`${next.date}T12:00:00`)
    setCalMonth(new Date(d.getFullYear(), d.getMonth(), 1))
  }

  function removeSlot(key) {
    setSlots((prev) => {
      if (prev.length <= 1) return prev
      const next = prev.filter((s) => s.key !== key)
      if (activeSlotKey === key) {
        setActiveSlotKey(next[0]?.key || null)
      }
      return next
    })
  }

  function selectSlot(slot) {
    setActiveSlotKey(slot.key)
    const d = parseLocal(`${slot.date}T12:00:00`)
    setCalMonth(new Date(d.getFullYear(), d.getMonth(), 1))
  }

  const editorConflict = isEdit ? conflictWarn : activeSlot?.conflictWarn || ''
  const editorPreviewEnd = isEdit ? previewEnd : activeSlot?.previewEnd || ''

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
        <Link to={`/agenda?data=${editorDate}`} className="close-btn" aria-label="Fechar">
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

        {!isEdit ? (
          <div className="slot-list" aria-label="Horários do lote">
            <div className="slot-list-head">
              <p className="slot-list-title">Horários</p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={addSlot}>
                + Adicionar horário
              </button>
            </div>
            <ul className="slot-rows">
              {slots.map((slot, index) => {
                const svc = services.find((s) => String(s.id) === String(slot.serviceId))
                const selected = slot.key === activeSlot?.key
                return (
                  <li key={slot.key}>
                    <button
                      type="button"
                      className={`slot-row${selected ? ' selected' : ''}${slot.conflictWarn ? ' conflict' : ''}`}
                      onClick={() => selectSlot(slot)}
                    >
                      <span className="slot-row-index">{index + 1}</span>
                      <span className="slot-row-body">
                        <strong>
                          {slot.date} · {slot.time}
                          {slot.previewEnd ? ` → ${slot.previewEnd}` : ''}
                        </strong>
                        <span className="muted">
                          {svc ? svc.name : 'Escolha o serviço'}
                          {slot.conflictWarn ? ' · conflito' : ''}
                        </span>
                      </span>
                    </button>
                    {slots.length > 1 ? (
                      <button
                        type="button"
                        className="slot-remove"
                        aria-label={`Remover horário ${index + 1}`}
                        onClick={() => removeSlot(slot.key)}
                      >
                        ×
                      </button>
                    ) : null}
                  </li>
                )
              })}
            </ul>
            <p className="muted" style={{ margin: '8px 0 0', fontSize: '0.8rem' }}>
              Ao salvar, enviamos um WhatsApp com todos os horários (stub se Evolution estiver
              desligada). Lembretes 24h antes continuam automáticos.
            </p>
          </div>
        ) : null}

        <Field
          label={isEdit ? 'Serviço' : `Serviço · horário ${slots.findIndex((s) => s.key === activeSlot?.key) + 1 || 1}`}
          hint={
            selectedService
              ? `Duração: ${selectedService.durationMinutes} min${editorPreviewEnd ? ` · termina às ${editorPreviewEnd}` : ''}`
              : undefined
          }
        >
          <select
            className="input"
            value={editorServiceId}
            onChange={(e) => setEditorServiceId(e.target.value)}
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
                      onClick={() => setEditorDate(toInputDate(cell))}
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
              Horário · <span style={{ fontWeight: 500, color: 'var(--ink)' }}>{editorTime}</span>
              {editorPreviewEnd ? (
                <span style={{ marginLeft: 6 }}>
                  → <span style={{ fontWeight: 500, color: 'var(--ink)' }}>{editorPreviewEnd}</span>
                </span>
              ) : null}
            </p>
            <label style={{ display: 'block', marginBottom: 8 }}>
              <span className="sr-only">Horário exato</span>
              <input
                className="input"
                type="time"
                value={editorTime}
                onChange={(e) => setEditorTime(e.target.value)}
                required
              />
            </label>
            <div className="time-list" role="listbox" aria-label="Atalhos de horário">
              {TIME_OPTIONS.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="option"
                  aria-selected={t === editorTime}
                  className={`time-option${t === editorTime ? ' selected' : ''}`}
                  onClick={(e) => {
                    setEditorTime(t)
                    e.currentTarget.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>

        {editorConflict ? (
          <Alert tone="error">
            {editorConflict}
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
        {error && error !== editorConflict ? <Alert tone="error">{error}</Alert> : null}

        {isEdit && status === 'SCHEDULED' ? (
          <div className="page-actions" style={{ justifyContent: 'flex-start' }}>
            <Button
              type="button"
              variant="secondary"
              onClick={handleReminder}
              disabled={sendingReminder || cancelling || deleting}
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
          disabled={
            isEdit
              ? saving ||
                cancelling ||
                deleting ||
                !clients.length ||
                Boolean(conflictWarn) ||
                status === 'CANCELLED'
              : createDisabled
          }
        >
          {saving
            ? 'SALVANDO…'
            : isEdit
              ? 'SALVAR ALTERAÇÕES'
              : slots.length > 1
                ? `CRIAR ${slots.length} HORÁRIOS + WHATSAPP`
                : 'CRIAR AGENDAMENTO + WHATSAPP'}
        </button>

        {isEdit && status === 'SCHEDULED' ? (
          <div className="page-actions" style={{ justifyContent: 'stretch', gap: 12 }}>
            <button
              type="button"
              className="btn btn-secondary btn-pill"
              onClick={handleCancel}
              disabled={saving || cancelling || deleting}
              style={{ flex: 1 }}
            >
              {cancelling ? 'CANCELANDO…' : 'CANCELAR AGENDAMENTO'}
            </button>
            <button
              type="button"
              className="btn btn-danger btn-pill"
              onClick={handleDelete}
              disabled={saving || cancelling || deleting}
              style={{ flex: 1 }}
            >
              {deleting ? 'EXCLUINDO…' : 'EXCLUIR AGENDAMENTO'}
            </button>
          </div>
        ) : null}

        {isEdit && status === 'CANCELLED' ? (
          <button
            type="button"
            className="btn btn-danger btn-pill"
            onClick={handleDelete}
            disabled={saving || deleting}
          >
            {deleting ? 'EXCLUINDO…' : 'EXCLUIR AGENDAMENTO'}
          </button>
        ) : null}
      </form>
    </div>
  )
}
