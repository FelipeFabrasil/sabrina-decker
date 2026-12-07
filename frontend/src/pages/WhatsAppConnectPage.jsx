import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Alert, Button, Field, PageHeader } from '../components/ui'
import { copyText, whatsappDigits } from '../lib/format'

/** Background poll: status only — never POST pairing-code / GET qr. */
const STATUS_POLL_MS = 4000
/** UI expiry hint; backend reuses the same code for ~50s unless force. */
const CODE_TTL_MS = 60_000

function formatPairingCode(code) {
  const raw = String(code || '')
    .replace(/\s+/g, '')
    .toUpperCase()
  if (raw.length === 8) {
    return `${raw.slice(0, 4)}-${raw.slice(4)}`
  }
  return raw
}

function formatCountdown(msLeft) {
  const totalSec = Math.max(0, Math.ceil(msLeft / 1000))
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export default function WhatsAppConnectPage() {
  const [status, setStatus] = useState(null)
  const [qr, setQr] = useState(null)
  const [pairing, setPairing] = useState(null)
  const [codeIssuedAt, setCodeIssuedAt] = useState(null)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [mode, setMode] = useState('phone') // phone | qr
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const pollRef = useRef(null)
  const generatingRef = useRef(false)

  const clearPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }, [])

  const refreshStatus = useCallback(async () => {
    const next = await api.whatsappStatus()
    setStatus(next)
    if (next?.connected) {
      setQr(null)
      setPairing(null)
      setCodeIssuedAt(null)
    }
    return next
  }, [])

  const applyConnectedPayload = useCallback((payload) => {
    if (!payload?.connected) return
    setStatus({
      configured: payload.configured,
      connected: true,
      status: 'conectado',
      state: payload.state,
      instance: payload.instance,
      detail: payload.detail,
    })
    setQr(null)
    setPairing(null)
    setCodeIssuedAt(null)
  }, [])

  const loadQr = useCallback(async () => {
    const payload = await api.whatsappQr()
    setQr(payload)
    applyConnectedPayload(payload)
    return payload
  }, [applyConnectedPayload])

  const requestPairingCode = useCallback(
    async (rawPhone, { force = false } = {}) => {
      const digits = whatsappDigits(rawPhone)
      if (!digits || (digits.length !== 12 && digits.length !== 13)) {
        throw new Error('Informe DDD + número (ex.: 11987654321)')
      }
      const payload = await api.whatsappPairingCode(digits, { force })
      setPairing(payload)
      if (payload?.pairingCode) {
        setCodeIssuedAt(Date.now())
      } else {
        setCodeIssuedAt(null)
      }
      applyConnectedPayload(payload)
      return payload
    },
    [applyConnectedPayload],
  )

  const bootstrap = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      await refreshStatus()
    } catch (err) {
      setError(err.message || 'Não foi possível consultar o WhatsApp')
    } finally {
      setLoading(false)
    }
  }, [refreshStatus])

  useEffect(() => {
    bootstrap()
    return clearPoll
  }, [bootstrap, clearPoll])

  // Status-only poll while disconnected. Never regenerates pairing code or QR.
  useEffect(() => {
    clearPoll()
    const needsPoll = status?.configured && !status?.connected
    if (!needsPoll) return undefined

    pollRef.current = setInterval(async () => {
      try {
        const next = await refreshStatus()
        if (next.connected) {
          setInfo('WhatsApp conectado com sucesso.')
          clearPoll()
        }
      } catch {
        // Keep polling; transient Evolution hiccups are common during pairing.
      }
    }, STATUS_POLL_MS)

    return clearPoll
  }, [status?.configured, status?.connected, clearPoll, refreshStatus])

  // Tick countdown for the visible pairing code (does not call the API).
  useEffect(() => {
    if (!pairing?.pairingCode || !codeIssuedAt) return undefined
    setNowMs(Date.now())
    const id = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(id)
  }, [pairing?.pairingCode, codeIssuedAt])

  const codeMsLeft =
    pairing?.pairingCode && codeIssuedAt ? CODE_TTL_MS - (nowMs - codeIssuedAt) : 0
  const codeExpired = Boolean(pairing?.pairingCode && codeIssuedAt && codeMsLeft <= 0)
  const hasLiveCode = Boolean(pairing?.pairingCode && !codeExpired)

  async function handleGenerateCode(event, { force = false } = {}) {
    event?.preventDefault()
    if (generatingRef.current) return
    generatingRef.current = true
    setBusy(true)
    setError('')
    setInfo('')
    try {
      const wantForce = force || hasLiveCode
      const payload = await requestPairingCode(phone, { force: wantForce })
      setMode('phone')
      if (payload?.pairingCode) {
        setInfo(
          wantForce
            ? 'Novo código gerado. Digite-o no WhatsApp do celular.'
            : 'Código gerado. Digite-o no WhatsApp do celular.',
        )
      } else {
        setError(
          payload?.detail ||
            'Código ainda não disponível. Toque em Gerar código de novo em instantes.',
        )
      }
    } catch (err) {
      setInfo('')
      setError(err.message || 'Falha ao gerar o código')
    } finally {
      generatingRef.current = false
      setBusy(false)
    }
  }

  async function handleCopyCode() {
    const code = pairing?.pairingCode
    if (!code || codeExpired) return
    setBusy(true)
    setError('')
    try {
      await copyText(code)
      setInfo('Código copiado.')
    } catch (err) {
      setError(err.message || 'Não foi possível copiar')
    } finally {
      setBusy(false)
    }
  }

  async function handleShowQr() {
    setMode('qr')
    setBusy(true)
    setError('')
    setInfo('')
    try {
      await loadQr()
    } catch (err) {
      setError(err.message || 'Falha ao carregar o QR')
    } finally {
      setBusy(false)
    }
  }

  async function handleRefreshQr() {
    setBusy(true)
    setError('')
    setInfo('')
    try {
      await loadQr()
      setInfo('QR atualizado. Escaneie a partir de um computador ou outro aparelho.')
    } catch (err) {
      setError(err.message || 'Falha ao atualizar o QR')
    } finally {
      setBusy(false)
    }
  }

  async function handleDisconnect() {
    if (!window.confirm('Desconectar o WhatsApp desta agenda?')) return
    setBusy(true)
    setError('')
    setInfo('')
    try {
      const next = await api.whatsappDisconnect()
      setStatus(next)
      setQr(null)
      setPairing(null)
      setCodeIssuedAt(null)
      setMode('phone')
      setInfo('WhatsApp desconectado.')
    } catch (err) {
      setError(err.message || 'Falha ao desconectar')
    } finally {
      setBusy(false)
    }
  }

  async function handleReconnect() {
    setBusy(true)
    setError('')
    setInfo('')
    try {
      await api.whatsappReconnect()
      setQr(null)
      setPairing(null)
      setCodeIssuedAt(null)
      setMode('phone')
      const next = await refreshStatus()
      setInfo(
        next.connected
          ? 'WhatsApp já estava conectado.'
          : 'Pronto para parear de novo — use o código no celular.',
      )
    } catch (err) {
      setError(err.message || 'Falha ao reconectar')
    } finally {
      setBusy(false)
    }
  }

  const connected = Boolean(status?.connected)
  const configured = status?.configured !== false
  const statusLabel = connected ? 'Conectado' : 'Desconectado'
  const displayCode = formatPairingCode(pairing?.pairingCode)
  const generateLabel = hasLiveCode
    ? busy && mode === 'phone'
      ? 'Gerando…'
      : 'Gerar novo código'
    : busy && mode === 'phone'
      ? 'Gerando…'
      : 'Gerar código'

  return (
    <div className="agenda-surface animate-fade">
      <PageHeader
        title="Conectar WhatsApp"
        subtitle="Pareie o número da Sabrina pelo celular (código) ou pelo QR no computador."
        actions={
          <Link to="/conta" className="btn btn-ghost whatsapp-back-conta">
            Conta
          </Link>
        }
      />

      <div className="whatsapp-connect card">
        <div className="whatsapp-status-row">
          <span className="whatsapp-status-label">Status</span>
          <span
            className={`whatsapp-status-pill ${connected ? 'is-on' : 'is-off'}`}
            aria-live="polite"
          >
            <span className="whatsapp-status-dot" aria-hidden />
            {loading ? 'Verificando…' : statusLabel}
          </span>
        </div>

        {status?.instance ? (
          <p className="muted whatsapp-instance">
            Instância: <strong>{status.instance}</strong>
          </p>
        ) : null}

        {!configured ? (
          <Alert tone="error">
            Evolution API não está configurada neste ambiente. Peça ao responsável pelo deploy
            para definir as variáveis EVOLUTION_* no servidor.
          </Alert>
        ) : null}

        {connected ? (
          <p className="whatsapp-lead">
            Pronto. Envio de agenda e lembretes automáticos de 24h usam este número.
          </p>
        ) : null}

        {!connected && configured ? (
          <>
            <div className="whatsapp-mode-tabs" role="tablist" aria-label="Forma de conexão">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'phone'}
                className={`whatsapp-mode-tab ${mode === 'phone' ? 'is-active' : ''}`}
                onClick={() => setMode('phone')}
              >
                Conectar pelo celular (código)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'qr'}
                className={`whatsapp-mode-tab ${mode === 'qr' ? 'is-active' : ''}`}
                onClick={handleShowQr}
              >
                QR no computador
              </button>
            </div>

            {mode === 'phone' ? (
              <div className="whatsapp-phone-block">
                <ol className="whatsapp-steps">
                  <li>Digite o WhatsApp da Sabrina (DDD + número) e toque em Gerar código.</li>
                  <li>
                    No celular: <strong>WhatsApp → Aparelhos conectados → Conectar um aparelho →
                    Conectar com número de telefone</strong>.
                  </li>
                  <li>Digite o código de 8 caracteres que aparecer abaixo (válido por cerca de 1 min).</li>
                </ol>

                <form
                  onSubmit={(event) => handleGenerateCode(event)}
                  className="whatsapp-phone-form"
                >
                  <Field label="WhatsApp (DDD + número)" hint="Ex.: 11987654321">
                    <input
                      className="input"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      placeholder="11987654321"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                    />
                  </Field>
                  <Button type="submit" className="btn-primary" disabled={busy || loading}>
                    {generateLabel}
                  </Button>
                </form>

                {pairing?.pairingCode ? (
                  <div className="whatsapp-code-panel" aria-live="polite">
                    <p className="whatsapp-code-label">
                      {codeExpired ? 'Código expirado' : 'Seu código'}
                    </p>
                    <p
                      className={`whatsapp-code-value font-display ${codeExpired ? 'is-expired' : ''}`}
                    >
                      {displayCode}
                    </p>
                    {!codeExpired ? (
                      <p className="whatsapp-code-ttl muted">
                        Expira em {formatCountdown(codeMsLeft)} — digite no celular antes disso.
                      </p>
                    ) : (
                      <p className="whatsapp-code-ttl muted">
                        Toque em Gerar novo código para pedir outro.
                      </p>
                    )}
                    <div className="whatsapp-code-actions">
                      {!codeExpired ? (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={handleCopyCode}
                          disabled={busy}
                        >
                          Copiar código
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={(event) => handleGenerateCode(event, { force: true })}
                        disabled={busy || loading}
                      >
                        Gerar novo código
                      </Button>
                    </div>
                    <p className="muted whatsapp-poll-hint">
                      Status atualiza sozinho até conectar — o código só muda se você pedir outro.
                    </p>
                  </div>
                ) : pairing?.detail ? (
                  <p className="muted">{pairing.detail}</p>
                ) : null}
              </div>
            ) : (
              <div className="whatsapp-qr-block">
                <p className="whatsapp-lead">
                  Use em um computador (ou outro aparelho): escaneie o QR com o WhatsApp da
                  Sabrina — WhatsApp → Aparelhos conectados → Conectar um aparelho.
                </p>
                <div className="whatsapp-qr-frame" aria-label="QR Code do WhatsApp">
                  {qr?.qrBase64 ? (
                    <img src={qr.qrBase64} alt="QR Code para conectar o WhatsApp" />
                  ) : (
                    <p className="muted">
                      {qr?.detail || (busy ? 'Carregando QR…' : 'QR indisponível — toque em Atualizar')}
                    </p>
                  )}
                </div>
                <p className="muted whatsapp-poll-hint">
                  Status atualiza sozinha até conectar. Atualize o QR manualmente se expirar.
                </p>
                <Button
                  type="button"
                  className="btn-primary"
                  onClick={handleRefreshQr}
                  disabled={busy || loading}
                >
                  {busy ? 'Aguarde…' : 'Atualizar QR'}
                </Button>
              </div>
            )}
          </>
        ) : null}

        {info ? <Alert tone="ok">{info}</Alert> : null}
        {error ? <Alert tone="error">{error}</Alert> : null}

        <div className="whatsapp-actions">
          {connected ? (
            <Button
              type="button"
              variant="secondary"
              onClick={handleDisconnect}
              disabled={busy || loading}
            >
              Desconectar
            </Button>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            onClick={handleReconnect}
            disabled={busy || loading || !configured}
          >
            {connected ? 'Reconectar' : 'Recomeçar pareamento'}
          </Button>
        </div>
      </div>
    </div>
  )
}
