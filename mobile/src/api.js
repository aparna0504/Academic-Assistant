import Constants from 'expo-constants'
import { fetch } from 'expo/fetch'

// While developing, the backend runs on the same computer as the Expo server.
// For an installed app, set EXPO_PUBLIC_API_URL to the backend's address instead.
const computer = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost'
const SERVER = process.env.EXPO_PUBLIC_API_URL ?? `http://${computer}:8000`

// Set by session.js when someone logs in or out.
export const session = { token: null, onExpired: () => {} }

// For files and page images, which are loaded without api().
export const fileSource = (path) => ({
  uri: `${SERVER}/api${path}`,
  headers: { Authorization: `Bearer ${session.token}` },
})

// Calls the backend and throws an Error with a message that can be shown on the screen.
// `data` is sent as JSON, and `form` as a form with files.
export async function api(method, path, { data, form } = {}) {
  const { token } = session
  const headers = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (data) headers['Content-Type'] = 'application/json'
  let response
  try {
    response = await fetch(`${SERVER}/api${path}`, { method, headers, body: data ? JSON.stringify(data) : form })
  } catch (error) {
    console.warn(path, error)
    throw new Error("Can't reach the server. Check that it is running and your phone is on the same Wi-Fi.")
  }
  if (response.status === 204) return null
  const body = await response.json().catch(() => null)
  if (response.ok) return body
  if (response.status === 401 && token && token === session.token) session.onExpired()
  throw new Error(typeof body?.detail === 'string' ? body.detail : 'Please check what you entered and try again.')
}
