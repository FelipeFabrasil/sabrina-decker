import { createContext, useContext, useMemo, useState } from 'react'
import { api } from './api'

const AuthContext = createContext(null)

function persistSession(result, setToken, setUser) {
  localStorage.setItem('sd_token', result.token)
  localStorage.setItem(
    'sd_user',
    JSON.stringify({ email: result.email, name: result.name }),
  )
  setToken(result.token)
  setUser({ email: result.email, name: result.name })
  return result
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('sd_token'))
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('sd_user')
    return raw ? JSON.parse(raw) : null
  })

  const value = useMemo(
    () => ({
      token,
      user,
      isAuthenticated: Boolean(token),
      async checkPasswordStatus(email) {
        const result = await api.authStatus(email)
        return Boolean(result?.needsPasswordSetup)
      },
      async login(email, password) {
        const result = await api.login(email, password)
        return persistSession(result, setToken, setUser)
      },
      async setupPassword(email, inviteCode, password) {
        const result = await api.setupPassword(email, inviteCode, password)
        return persistSession(result, setToken, setUser)
      },
      async resetPassword(email, inviteCode, password) {
        const result = await api.resetPassword(email, inviteCode, password)
        return persistSession(result, setToken, setUser)
      },
      async changePassword(currentPassword, newPassword) {
        await api.changePassword(currentPassword, newPassword)
      },
      logout() {
        localStorage.removeItem('sd_token')
        localStorage.removeItem('sd_user')
        setToken(null)
        setUser(null)
      },
    }),
    [token, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return ctx
}
