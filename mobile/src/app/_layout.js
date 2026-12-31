import { Stack, usePathname } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useState } from 'react'
import { View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { stackHeader } from '../AppHeader'
import Button from '../Button'
import Login from '../Login'
import Opening from '../Opening'
import { SessionProvider, useSession } from '../session'
import { colors, useLook } from '../theme'
import { ErrorText, Screen } from '../ui'

// Gives screens opened from a link or a reload a way back to the tabs.
export const unstable_settings = { anchor: '(tabs)' }

export default function Layout() {
  return (
    <SessionProvider>
      <App />
    </SessionProvider>
  )
}

function App() {
  const { dark } = useLook()
  const { status } = useSession()
  const [opening, setOpening] = useState(true)
  const pathname = usePathname()
  // These start with a dark green panel.
  const green = /^\/(account|progress|subject\/\d+)$/.test(pathname)
  return (
    <>
      <Pages />
      {opening && <Opening ready={status !== 'loading'} onDone={() => setOpening(false)} />}
      <StatusBar style={dark || green || opening ? 'light' : 'dark'} />
    </>
  )
}

function Pages() {
  const { user, status, start } = useSession()
  if (status === 'loading') return <View style={{ flex: 1, backgroundColor: colors.page }} />
  if (status !== 'ready') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.page }}>
        <Screen>
          <ErrorText>{status}</ErrorText>
          <Button title="Try again" onPress={start} />
        </Screen>
      </SafeAreaView>
    )
  }
  if (!user) return <Login />
  return (
    <Stack
      key={user.id}
      screenOptions={{
        title: '',
        header: stackHeader,
        contentStyle: { backgroundColor: colors.page },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Back' }} />
    </Stack>
  )
}
