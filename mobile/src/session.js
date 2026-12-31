// Who is logged in. The login is kept on the phone until they log out.
import { createContext, use, useEffect, useState } from 'react'
import { api, session } from './api'
import * as storage from './storage'
import { loadLook, useLook } from './theme'

const KEY = 'token'
const Session = createContext(null)
export function useSession() {
  useLook()
  return use(Session)
}

export function SessionProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('loading') // loading, ready or an error message

  const refresh = async () => setUser(await api('GET', '/me'))

  function forget() {
    session.token = null
    setUser(null)
    return storage.forget(KEY)
  }

  async function start() {
    setStatus('loading')
    session.onExpired = forget
    try {
      await loadLook().catch(() => {}) // the look must never stop someone logging in
      session.token = await storage.recall(KEY)
      if (session.token) await refresh()
      setStatus('ready')
    } catch (error) {
      // An expired login has been forgotten by now. Anything else is worth trying again.
      setStatus(session.token ? error.message : 'ready')
    }
  }

  useEffect(() => { start() }, [])

  async function login(email, password) {
    const { token } = await api('POST', '/login', { data: { email, password } })
    session.token = token
    await storage.keep(KEY, token)
    await refresh()
  }

  async function logout() {
    await api('POST', '/logout').catch(() => {}) // logging out must also work offline
    await forget()
  }

  return <Session value={{ user, status, start, login, logout, refresh }}>{children}</Session>
}
