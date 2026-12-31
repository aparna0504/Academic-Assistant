import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { api } from './api'
import { useLook } from './theme'

// Loads a path every time the screen is opened or returned to. A null path loads nothing.
export function useLoad(path) {
  useLook()
  const [state, setState] = useState({})
  const reload = useCallback(async () => {
    if (!path) return
    try {
      const data = await api('GET', path)
      setState({ path, data })
    } catch (error) {
      setState((old) => ({ ...old, error: error.message }))
    }
  }, [path])
  useFocusEffect(useCallback(() => { reload() }, [reload]))
  return { data: state.path === path ? state.data : undefined, error: state.error, reload }
}

// Runs something the person asked for, one at a time, and keeps its error message for the screen.
export function useAction() {
  useLook()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  async function run(action) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }
  return { run, busy, error }
}
