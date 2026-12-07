import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Alert, Button, PageHeader } from '../components/ui'

const POLL_MS = 4000

export default function WhatsAppConnectPage() {
  const [status, setStatus] = useState(null)
  const [qr, setQr] = useState(null)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const pollRef = useRef(null)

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

  const loadQr = useCallback(async () => {
    const payload = await api.whatsappQr()
    setQr(payload)
    if (payload.connected) {
      setStatus({
        configured: payload.configured,
        connected: true,
        status: 'conectado',
        state: payload.state,
        instance: payload.instance,
        detail: payload.detail,
      })
    }
    return payload
  }, [])

  const bootstrap = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const next = await refreshStatus()
      if (next.configured && !next.connected) {
        await loadQr()
      } else {
        setQr(null)
      }
    } catch (err) {
      setError(err.message || 'Não foi possível consultar o WhatsApp')
    } finally {
      setLoading(false)
    }
  }, [loadQr, refreshStatus])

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
          clearPoll()
          return
        }
        // Refresh QR periodically while waiting for the scan.
        await loadQr()
      } catch {
        // Keep polling; transient Evolution hiccups are common during pairing.
      }
    }, POLL_MS)

    return clearPoll
  }, [status?.configured, status?.connected, clearPoll, loadQr, refreshStatus])

  async function handleRefreshQr() {
    setBusy(true)
    setError('')
    setInfo('')
    try {
      await loadQr()
      setInfo('QR atualizado. Escaneie com o celular da Sabrina.')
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
      setInfo('WhatsApp desconectado.')
      if (next.configured) {
        await loadQr()
      }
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
      const payload = await api.whatsappReconnect()
      setQr(payload)
      setStatus({
        configured: payload.configured,
        connected: payload.connected,
        status: payload.status,
        state: payload.state,
        instance: payload.instance,
        detail: payload.detail,
      })
      setInfo(
        payload.connected
          ? 'WhatsApp já estava conectado.'
          : 'Novo QR gerado. Escaneie no celular.',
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

  return (
    <div className="agenda-surface animate-fade">
      <PageHeader
        title="Conectar WhatsApp"
        subtitle="Pareie o número da Sabrina com a agenda. A chave da Evolution fica só no servidor."
        actions={
          <Link to="/conta" className="btn btn-ghost">
            Voltar à conta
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
        ) : configured ? (
          <div className="whatsapp-qr-block">
            <p className="whatsapp-lead">
              No celular da Sabrina: WhatsApp → Aparelhos conectados → Conectar um aparelho →
              escaneie o QR abaixo.
            </p>
            <div className="whatsapp-qr-frame" aria-label="QR Code do WhatsApp">
              {qr?.qrBase64 ? (
                <img src={qr.qrBase64} alt="QR Code para conectar o WhatsApp" />
              ) : (
                <p className="muted">
                  {qr?.detail || (loading ? 'Carregando QR…' : 'QR indisponível — toque em Atualizar')}
                </p>
              )}
            </div>
            {qr?.pairingCode ? (
              <p className="whatsapp-pairing">
                Código de pareamento: <strong>{qr.pairingCode}</strong>
              </p>
            ) : null}
            <p className="muted whatsapp-poll-hint">
              Esta tela atualiza sozinha até conectar.
            </p>
          </div>
        ) : null}

        {info ? <Alert tone="ok">{info}</Alert> : null}
        {error ? <Alert tone="error">{error}</Alert> : null}

        <div className="whatsapp-actions">
          {!connected && configured ? (
            <Button
              type="button"
              className="btn-primary"
              onClick={handleRefreshQr}
              disabled={busy || loading}
            >
              {busy ? 'Aguarde…' : 'Atualizar QR'}
            </Button>
          ) : null}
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
            {connected ? 'Reconectar' : 'Gerar novo QR'}
          </Button>
        </div>
      </div>
    </div>
  )
}
