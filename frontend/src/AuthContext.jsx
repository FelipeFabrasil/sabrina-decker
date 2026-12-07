import { createContext, useContext, useMemo, useState } from 'react'
import { api } from './api'

const AuthContext = createContext(null)

function persistSession(result, setToken, setUser) {
  localStorage.setItem('sd_token', result.token)
  localStorage.setItem(
    'sd_user',
    JSON.stringify({ username: result.username, name: result.name }),
  )
  setToken(result.token)
  setUser({ username: result.username, name: result.name })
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
      async checkPasswordStatus(username) {
        const result = await api.authStatus(username)
        return Boolean(result?.needsPasswordSetup)
      },
      async login(username, password) {
        const result = await api.login(username, password)
        return persistSession(result, setToken, setUser)
      },
      async setupPassword(username, inviteCode, password) {
        const result = await api.setupPassword(username, inviteCode, password)
        return persistSession(result, setToken, setUser)
      },
      async resetPassword(username, inviteCode, password) {
        const result = await api.resetPassword(username, inviteCode, password)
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
