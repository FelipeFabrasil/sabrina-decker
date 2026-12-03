import { createContext, useContext, useMemo, useState } from 'react'
import { api } from './api'

const AuthContext = createContext(null)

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
      async login(email, password) {
        const result = await api.login(email, password)
        localStorage.setItem('sd_token', result.token)
        localStorage.setItem(
          'sd_user',
          JSON.stringify({ email: result.email, name: result.name }),
        )
        setToken(result.token)
        setUser({ email: result.email, name: result.name })
        return result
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
