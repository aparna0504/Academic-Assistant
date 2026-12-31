// The app's colours, deep green with warm off-white, in light and dark.
// `colors` and styles made with `themed` always give the look in use now. Screens draw again when it changes,
// because the hooks they use (useLoad, useAction and useSession) call useLook.
import { useSyncExternalStore } from 'react'
import { Appearance, Platform, StyleSheet } from 'react-native'
import { keep, recall } from './storage'

const light = {
  ink: '#14201a',
  muted: '#646c67',
  line: '#ebe8de',
  border: '#c4bfb0',
  page: '#faf9f5',
  card: '#ffffff',
  inset: '#faf8f2', // a part of a card that is set apart
  panel: '#f1efe8',
  track: '#e6e3d8', // the empty part of a bar
  highlight: '#fdf1dc', // new or chosen
  accent: '#0b3d2a',
  accentSoft: '#eceee5',
  onAccent: '#ffffff',
  hero: '#0b3d2a', // the large panels with white text
  heroSoft: '#1a5a41', // a card on one of those
  error: '#a82a1e',
  errorSoft: '#fce8e6',
  errorLine: '#f6cfcb',
  good: '#1e7e34',
  goodSoft: '#e6f4ea',
  goodLine: '#bfe3c9',
  fair: '#9a5b00',
  fairSoft: '#fef3e0',
  onStatus: '#ffffff', // on solid error, good or fair
  champagne: '#e8d5a8',
}

const dark = {
  ink: '#f3ead2',
  muted: '#a9b8ae',
  line: '#2c4a3d',
  border: '#64816f',
  page: '#10201a',
  card: '#1a3329',
  inset: '#162b22',
  panel: '#223d31',
  track: '#32503f',
  highlight: '#28453a',
  accent: '#e8d5a8',
  accentSoft: '#2f4d3f',
  onAccent: '#1a2c22',
  hero: '#123f2d',
  heroSoft: '#225e46',
  error: '#ff9d92',
  errorSoft: '#43221f',
  errorLine: '#6b3530',
  good: '#86d39a',
  goodSoft: '#1c4429',
  goodLine: '#2f6a42',
  fair: '#f0b75e',
  fairSoft: '#42331a',
  onStatus: '#10201a',
  champagne: '#e8d5a8',
}

// For large headings on green. Every phone already has these.
export const serif = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, "Noto Serif", serif' })

export const LOOKS = [
  { value: 'system', label: 'Same as phone' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const KEY = 'look'
let choice = 'system'
let current = light
const listeners = new Set()

function update() {
  const isDark = choice === 'dark' || (choice === 'system' && Appearance.getColorScheme() === 'dark')
  current = isDark ? dark : light
  listeners.forEach((listener) => listener())
}
Appearance.addChangeListener(update)
update()

export const colors = new Proxy({}, { get: (_, name) => current[name] })

// Like StyleSheet.create, with a function that makes the styles, so that each look gets its own.
export function themed(make) {
  const made = new Map()
  return new Proxy({}, {
    get(_, name) {
      if (!made.has(current)) made.set(current, StyleSheet.create(make()))
      return made.get(current)[name]
    },
  })
}

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const snapshot = () => `${choice} ${current === dark ? 'dark' : 'light'}`

// The look the person chose, and whether that is dark now. Draws the component again when it changes.
export function useLook() {
  const [chosen, shown] = useSyncExternalStore(subscribe, snapshot, snapshot).split(' ')
  return { look: chosen, dark: shown === 'dark' }
}

export function setLook(value) {
  choice = value
  update()
  return keep(KEY, value)
}

// Reads the choice kept on this phone. The app waits for it, so that it doesn't start in the wrong look.
export async function loadLook() {
  const kept = await recall(KEY)
  if (LOOKS.some((l) => l.value === kept)) choice = kept
  update()
}

// Subject and role colours are chosen for white text. This makes one readable as text or an icon on a card.
export function onCard(color) {
  if (current === light) return color
  const mix = (i) => Math.round(parseInt(color.slice(i, i + 2), 16) * 0.4 + 235 * 0.6)
  return `rgb(${mix(1)}, ${mix(3)}, ${mix(5)})`
}
// A faint wash of the same colour, for the circle behind its icon.
export const wash = (color) => (current === light ? `${color}1f` : colors.accentSoft)
