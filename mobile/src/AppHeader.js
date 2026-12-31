// The bar at the top of every screen once logged in.
// Options it reads: `title`, `headerTitle` (shown instead of the title; '' hides it), `headerSubtitle`, `headerRight`,
// and `headerColor`, which makes it a dark bar that joins the coloured panel below it.
import Ionicons from '@expo/vector-icons/Ionicons'
import { router, usePathname } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { api } from './api'
import { useSession } from './session'
import { colors, themed, useLook } from './theme'

export function AppHeader({ navigation, options, route, back, home }) {
  useLook()
  const insets = useSafeAreaInsets()
  const title = typeof options.headerTitle === 'string' ? options.headerTitle : options.title ?? route.name
  const right = options.headerRight?.({ tintColor: colors.accent })
  const color = options.headerColor

  return (
    <View style={[styles.bar, { paddingTop: insets.top }, color && { backgroundColor: color }]}>
      <View style={styles.row}>
        {back && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={6}
            onPress={() => (navigation.canGoBack() ? navigation.goBack() : router.replace('/'))}
            style={({ pressed }) => [styles.round, pressed && styles.pressed]}
          >
            <Ionicons name="arrow-back" size={22} color={colors.ink} />
          </Pressable>
        )}
        {home ? <Greeting /> : (
          <View style={styles.titles}>
            {title ? <Text accessibilityRole="header" style={[styles.title, color && styles.onColor]} numberOfLines={1}>{title}</Text> : null}
            {options.headerSubtitle ? <Text style={styles.subtitle} numberOfLines={1}>{options.headerSubtitle}</Text> : null}
          </View>
        )}
        {right ? <View style={styles.right}>{right}</View> : null}
        {!back && <Bell />}
        {!back && !color && <Avatar />}
      </View>
    </View>
  )
}

function Greeting() {
  const { user } = useSession()
  const hour = new Date().getHours()
  const part = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  return (
    <View style={styles.titles}>
      <Text style={styles.part}>{part},</Text>
      <Text accessibilityRole="header" style={styles.title} numberOfLines={1}>{user.name || user.email}</Text>
    </View>
  )
}

// Opens the alerts. A dot with the number shows when there are new ones.
function Bell() {
  const pathname = usePathname()
  const [unread, setUnread] = useState(0)
  useEffect(() => {
    api('GET', '/notifications').then((all) => setUnread(all.filter((n) => !n.read).length)).catch(() => {})
  }, [pathname])
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread ? `Alerts, ${unread} new` : 'Alerts'}
      hitSlop={4}
      onPress={() => router.push('/alerts')}
      style={({ pressed }) => [styles.round, pressed && styles.pressed]}
    >
      <Ionicons name="notifications-outline" size={22} color={colors.ink} />
      {unread > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{unread > 9 ? '9+' : unread}</Text></View>}
    </Pressable>
  )
}

export const initialsOf = (user) => (user.name || user.email).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')

// The person's initials. Opens their profile.
function Avatar() {
  const { user } = useSession()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Your profile"
      hitSlop={4}
      onPress={() => router.navigate('/account')}
      style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}
    >
      <Text style={styles.initials}>{initialsOf(user)}</Text>
    </Pressable>
  )
}

// For the `header` option. The first tab greets the person.
export const stackHeader = (props) => <AppHeader {...props} />
export const tabHeader = (props) => <AppHeader {...props} home={props.route.name === 'index'} />

const styles = themed(() => ({
  bar: { backgroundColor: colors.page },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 16, width: '100%', maxWidth: 720, alignSelf: 'center' },
  round: {
    width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card,
    boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 6, color: 'rgba(20,32,26,0.10)' }],
  },
  pressed: { opacity: 0.6 },
  titles: { flex: 1 },
  part: { color: colors.muted, fontSize: 14 },
  title: { color: colors.ink, fontSize: 20, fontWeight: '700' },
  onColor: { color: '#fff' },
  subtitle: { color: colors.muted, fontSize: 13, marginTop: 1 },
  right: { flexDirection: 'row', alignItems: 'center' },
  badge: {
    position: 'absolute', right: -3, top: -3, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.error,
  },
  badgeText: { color: colors.onStatus, fontSize: 11, fontWeight: '700' },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.hero, alignItems: 'center', justifyContent: 'center' },
  initials: { color: '#f3e3bd', fontSize: 15, fontWeight: '700' },
}))
