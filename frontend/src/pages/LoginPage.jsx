import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { BrandMark } from '../components/BrandMark'
import { Alert, Button, Field } from '../components/ui'
import { useAuth } from '../AuthContext'

export default function LoginPage() {
  const { isAuthenticated, login } = useAuth()
  const [email, setEmail] = useState('sabrina@decker.local')
  const [password, setPassword] = useState('sabrina123')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email, password)
    } catch (err) {
      setError(err.message || 'Credenciais inválidas')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-wrap animate-rise">
        <div className="login-hero">
          <BrandMark href={null} size="login" className="animate-brand" />
          <h1 className="font-brand login-brand-name">Sabrina Decker</h1>
          <p className="login-tag">Nail Designer</p>
          <p className="login-sub">Acesso da dona</p>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <Field label="E-mail">
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
            />
          </Field>
          <Field label="Senha">
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </Field>
          {error ? <Alert tone="error">{error}</Alert> : null}
          <Button type="submit" className="btn-primary" disabled={loading} style={{ width: '100%' }}>
            {loading ? 'Entrando…' : 'Entrar'}
          </Button>
        </form>
      </div>
    </div>
  )
}
