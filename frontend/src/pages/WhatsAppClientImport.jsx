import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Alert, Button } from '../components/ui'

function formatConnectedPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '')
  if (!digits) return null
  let rest = digits
  let country = ''
  if (rest.startsWith('55') && rest.length >= 12) {
    country = '+55 '
    rest = rest.slice(2)
  }
  if (rest.length === 11) {
    return `${country}(${rest.slice(0, 2)}) ${rest.slice(2, 7)}-${rest.slice(7)}`
  }
  if (rest.length === 10) {
    return `${country}(${rest.slice(0, 2)}) ${rest.slice(2, 6)}-${rest.slice(6)}`
  }
  return country ? `${country}${rest}` : rest
}

export default function WhatsAppClientImport({ onImported, onClose }) {
  const [preview, setPreview] = useState(null)
  const [selected, setSelected] = useState(() => new Set())
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [query, setQuery] = useState('')

  const createItems = useMemo(
    () => (preview?.contacts || []).filter((item) => item.action === 'create'),
    [preview],
  )

  const filteredContacts = useMemo(() => {
    const contacts = preview?.contacts || []
    const raw = query.trim().toLowerCase()
    if (!raw) return contacts
    const digits = raw.replace(/\D/g, '')
    return contacts.filter((item) => {
      const name = String(item.name || '').toLowerCase()
      const existing = String(item.existingClientName || '').toLowerCase()
      if (name.includes(raw) || existing.includes(raw)) return true
      if (!digits) return false
      return String(item.phone || '').replace(/\D/g, '').includes(digits)
    })
  }, [preview, query])

  const visibleCreateItems = useMemo(
    () => filteredContacts.filter((item) => item.action === 'create'),
    [filteredContacts],
  )

  const visibleCreateSelected =
    visibleCreateItems.length > 0 && visibleCreateItems.every((item) => selected.has(item.phone))

  const phonesToImport = useMemo(() => {
    if (!query.trim()) return [...selected]
    return visibleCreateItems.filter((item) => selected.has(item.phone)).map((item) => item.phone)
  }, [query, selected, visibleCreateItems])

  async function loadPreview() {
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const next = await api.previewWhatsAppClientImport()
      setPreview(next)
      setQuery('')
      setSelected(new Set((next.contacts || []).filter((c) => c.action === 'create').map((c) => c.phone)))
    } catch (err) {
      setPreview(null)
      setError(err.message || 'Não foi possível ler os contatos do WhatsApp')
    } finally {
      setLoading(false)
    }
  }

  function toggle(phone) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(phone)) next.delete(phone)
      else next.add(phone)
      return next
    })
  }

  function toggleAll() {
    const pool = query.trim() ? visibleCreateItems : createItems
    setSelected((current) => {
      const next = new Set(current)
      const allVisibleSelected = pool.length > 0 && pool.every((item) => next.has(item.phone))
      if (allVisibleSelected) {
        for (const item of pool) next.delete(item.phone)
      } else {
        for (const item of pool) next.add(item.phone)
      }
      return next
    })
  }

  function selectOnlyVisible() {
    setSelected(new Set(visibleCreateItems.map((item) => item.phone)))
  }

  async function confirm() {
    if (!preview || phonesToImport.length === 0) return
    setSaving(true)
    setError('')
    try {
      const next = await api.confirmWhatsAppClientImport({
        instance: preview.instance,
        phone: preview.phone,
        phones: phonesToImport,
      })
      setResult(next)
      await onImported?.()
    } catch (err) {
      setError(err.message || 'Não foi possível importar')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="card inline-form import-panel">
      <h2 className="font-display" style={{ margin: '0 0 8px', fontSize: '1.25rem' }}>
        Importar do WhatsApp
      </h2>
      <p className="muted" style={{ margin: '0 0 16px' }}>
        Lê só os contatos do número conectado nesta agenda. Clientes que já existem não são
        sobrescritos.
      </p>

      {!preview && !result ? (
        <div className="page-actions">
          <Button type="button" onClick={loadPreview} disabled={loading}>
            {loading ? 'Lendo contatos…' : 'Ver prévia'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      ) : null}

      {error ? (
        <Alert tone="error">
          {error}{' '}
          {/desconectado|conectar|configurado/i.test(error) ? (
            <Link to="/whatsapp">Conectar WhatsApp</Link>
          ) : null}
        </Alert>
      ) : null}

      {preview && !result ? (
        <>
          <p style={{ margin: '0 0 12px' }}>
            WhatsApp conectado:{' '}
            <strong>{formatConnectedPhone(preview.phone) || preview.phone}</strong>
            <span className="muted"> · instância {preview.instance}</span>
          </p>
          <p className="muted" style={{ margin: '0 0 16px' }}>
            {preview.createCount} para cadastrar · {preview.skipCount} já existem (não serão
            alterados). Grupos, o próprio número e conversas sem telefone ficam de fora.
          </p>

          {preview.contacts.length === 0 ? (
            <p className="muted">Nenhum contato com telefone neste WhatsApp.</p>
          ) : (
            <>
              <input
                className="input import-search"
                placeholder="Buscar contato por nome ou WhatsApp…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Buscar contato na prévia"
              />
              {query.trim() ? (
                <p className="muted import-search-meta">
                  {filteredContacts.length} contato{filteredContacts.length === 1 ? '' : 's'} na busca
                  {visibleCreateItems.length > 0 ? (
                    <>
                      {' · '}
                      <button type="button" className="import-text-btn" onClick={selectOnlyVisible}>
                        Marcar só estes
                      </button>
                    </>
                  ) : null}
                </p>
              ) : null}
              {filteredContacts.length === 0 ? (
                <p className="muted">Nenhum contato com esse nome ou WhatsApp.</p>
              ) : null}
              {visibleCreateItems.length > 0 ? (
                <label className="import-select-all">
                  <input
                    type="checkbox"
                    checked={visibleCreateSelected}
                    onChange={toggleAll}
                  />
                  {query.trim() ? 'Selecionar os novos da busca' : 'Selecionar todos os novos'}
                </label>
              ) : null}
              {filteredContacts.length > 0 ? (
              <ul className="list-panel import-list">
                {filteredContacts.map((item) => (
                  <li key={item.phone} className="list-row import-row">
                    {item.action === 'create' ? (
                      <input
                        type="checkbox"
                        checked={selected.has(item.phone)}
                        onChange={() => toggle(item.phone)}
                        aria-label={`Importar ${item.name}`}
                      />
                    ) : (
                      <span className="import-skip-mark" aria-hidden>
                        —
                      </span>
                    )}
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 600 }}>{item.name}</div>
                      <div className="muted" style={{ marginTop: 4 }}>
                        {item.phone}
                        {item.existingClientName
                          ? ` · cadastro atual: ${item.existingClientName}`
                          : ''}
                      </div>
                      <div className="muted" style={{ marginTop: 4, fontSize: '0.875rem' }}>
                        {item.reason}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              ) : null}
            </>
          )}

          <div className="page-actions" style={{ marginTop: 16 }}>
            <Button
              type="button"
              onClick={confirm}
              disabled={saving || phonesToImport.length === 0}
            >
              {saving
                ? 'Importando…'
                : `Importar ${phonesToImport.length} cliente${phonesToImport.length === 1 ? '' : 's'}`}
            </Button>
            <Button type="button" variant="secondary" onClick={loadPreview} disabled={loading || saving}>
              Atualizar prévia
            </Button>
            <Button type="button" variant="ghost" onClick={onClose}>
              Fechar
            </Button>
          </div>
        </>
      ) : null}

      {result ? (
        <>
          <Alert tone="ok">
            {result.created} cadastrado{result.created === 1 ? '' : 's'} · {result.skipped} já
            {result.skipped === 1 ? ' existia' : ' existiam'} (não alterados)
            {result.rejected ? ` · ${result.rejected} recusados` : ''}
          </Alert>
          <ul className="list-panel import-list">
            {result.results.map((item) => (
              <li key={`${item.phone}-${item.outcome}`} className="list-row">
                <div>
                  <div style={{ fontWeight: 600 }}>{item.name || item.phone}</div>
                  <div className="muted" style={{ marginTop: 4 }}>
                    {item.phone} · {item.reason}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="page-actions" style={{ marginTop: 16 }}>
            <Button type="button" onClick={onClose}>
              Concluir
            </Button>
          </div>
        </>
      ) : null}
    </section>
  )
}
