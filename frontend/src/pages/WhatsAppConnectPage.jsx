import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Alert, Button, Field, PageHeader } from '../components/ui'
import { copyText, whatsappDigits } from '../lib/format'

const POLL_MS = 4000

function formatPairingCode(code) {
  const raw = String(code || '')
    .replace(/\s+/g, '')
    .toUpperCase()
  if (raw.length === 8) {
    return `${raw.slice(0, 4)}-${raw.slice(4)}`
  }
  return raw
}

export default function WhatsAppConnectPage() {
  const [status, setStatus] = useState(null)
  const [qr, setQr] = useState(null)
  const [pairing, setPairing] = useState(null)
  const [mode, setMode] = useState('phone') // phone | qr
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const pollRef = useRef(null)
  const phoneRef = useRef('')

  const clearPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }, [])

  const refreshStatus = useCallback(async () => {
    const next = await api.whatsappStatus()
    setStatus(next)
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
  }, [])

  const loadQr = useCallback(async () => {
    const payload = await api.whatsappQr()
    setQr(payload)
    applyConnectedPayload(payload)
    return payload
  }, [applyConnectedPayload])

  const requestPairingCode = useCallback(
    async (rawPhone) => {
      const digits = whatsappDigits(rawPhone)
      if (!digits || (digits.length !== 12 && digits.length !== 13)) {
        throw new Error('Informe DDD + número (ex.: 11987654321)')
      }
      const payload = await api.whatsappPairingCode(digits)
      setPairing(payload)
      phoneRef.current = digits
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

  useEffect(() => {
    clearPoll()
    const needsPoll = status?.configured && !status?.connected
    if (!needsPoll) return undefined

    pollRef.current = setInterval(async () => {
      try {
        const next = await refreshStatus()
        if (next.connected) {
          setInfo('WhatsApp conectado com sucesso.')
          setQr(null)
          setPairing(null)
          clearPoll()
          return
        }
        if (mode === 'qr') {
          await loadQr()
        } else if (phoneRef.current) {
          // Refresh pairing code while waiting; Evolution rotates codes.
          try {
            const payload = await api.whatsappPairingCode(phoneRef.current)
            if (payload?.pairingCode) {
              setPairing(payload)
            }
            applyConnectedPayload(payload)
          } catch {
            // Keep the last good code on screen if a poll fails.
          }
        }
      } catch {
        // Keep polling; transient Evolution hiccups are common during pairing.
      }
    }, POLL_MS)

    return clearPoll
  }, [
    status?.configured,
    status?.connected,
    mode,
    clearPoll,
    loadQr,
    refreshStatus,
    applyConnectedPayload,
  ])

  async function handleGenerateCode(event) {
    event?.preventDefault()
    setBusy(true)
    setError('')
    setInfo('')
    try {
      const payload = await requestPairingCode(phone)
      setMode('phone')
      if (payload?.pairingCode) {
        setInfo('Código gerado. Digite-o no WhatsApp do celular.')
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
      setBusy(false)
    }
  }

  async function handleCopyCode() {
    const code = pairing?.pairingCode
    if (!code) return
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
      phoneRef.current = ''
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
      phoneRef.current = ''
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
                  <li>Digite o código de 8 caracteres que aparecer abaixo.</li>
                </ol>

                <form onSubmit={handleGenerateCode} className="whatsapp-phone-form">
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
                    {busy && mode === 'phone' ? 'Gerando…' : 'Gerar código'}
                  </Button>
                </form>

                {pairing?.pairingCode ? (
                  <div className="whatsapp-code-panel" aria-live="polite">
                    <p className="whatsapp-code-label">Seu código</p>
                    <p className="whatsapp-code-value font-display">{displayCode}</p>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleCopyCode}
                      disabled={busy}
                    >
                      Copiar código
                    </Button>
                    <p className="muted whatsapp-poll-hint">
                      Esta tela atualiza sozinha até conectar.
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
                  Esta tela atualiza sozinha até conectar.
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
