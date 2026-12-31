import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { alertKind } from '../alertKind'
import { api } from '../api'
import { useLoad } from '../hooks'
import { colors, themed } from '../theme'
import { Screen } from '../ui'

const DAY = 24 * 60 * 60 * 1000
const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()

function group(date) {
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / DAY)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return 'This week'
  return 'Earlier'
}

function ago(date) {
  const minutes = Math.round((Date.now() - date.getTime()) / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 24 * 60 && group(date) === 'Today') return `${Math.round(minutes / 60)} h ago`
  const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  if (group(date) === 'Yesterday') return time
  if (group(date) === 'This week') return `${date.toLocaleDateString(undefined, { weekday: 'long' })}, ${time}`
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function Alerts() {
  const alerts = useLoad('/notifications')
  const [filter, setFilter] = useState('all')
  const list = alerts.data ?? []
  // New ones stay marked until the next visit, so they can be told apart.
  const isNew = (a) => !a.read
  const newCount = list.filter(isNew).length

  useEffect(() => {
    if (newCount) api('POST', '/notifications/read').catch(() => {})
  }, [alerts.data, newCount])

  const shown = filter === 'new' ? list.filter(isNew) : list
  const groups = []
  for (const alert of shown) {
    const name = group(new Date(alert.created_at))
    if (groups.at(-1)?.name !== name) groups.push({ name, items: [] })
    groups.at(-1).items.push(alert)
  }

  return (
    <Screen title="Alerts" waitFor={alerts} onRefresh={alerts.reload}>
      {list.length === 0 ? <Empty /> : (
        <>
          <View style={styles.filters} accessibilityRole="radiogroup">
            <Filter label="All" count={list.length} on={filter === 'all'} onPress={() => setFilter('all')} />
            <Filter label="New" count={newCount} on={filter === 'new'} onPress={() => setFilter('new')} />
          </View>
          {shown.length === 0 && <Text style={styles.none}>You're all caught up. No new alerts.</Text>}
          {groups.map((g) => (
            <View key={g.name} style={styles.group}>
              <Text accessibilityRole="header" style={styles.groupName}>{g.name}</Text>
              <View style={styles.card}>
                {g.items.map((alert, i) => (
                  <Alert key={alert.id} alert={alert} isNew={isNew(alert)} last={i === g.items.length - 1} />
                ))}
              </View>
            </View>
          ))}
        </>
      )}
    </Screen>
  )
}

function Alert({ alert, isNew, last }) {
  const { icon, color, soft } = alertKind(alert.message)
  const when = ago(new Date(alert.created_at))
  const body = (
    <>
      <View style={[styles.icon, { backgroundColor: soft }]}>
        <Ionicons name={icon} size={22} color={color} />
      </View>
      <View style={styles.text}>
        <Text style={[styles.message, isNew && styles.messageNew]}>{alert.message}</Text>
        <Text style={styles.when}>{when}</Text>
      </View>
      {isNew && <View style={styles.dot} />}
      {alert.link && <Ionicons name="chevron-forward" size={18} color={colors.muted} />}
    </>
  )
  const style = [styles.alert, isNew && styles.alertNew, !last && styles.line]
  const label = `${isNew ? 'New. ' : ''}${alert.message} ${when}`
  if (!alert.link) return <View style={style} accessible accessibilityLabel={label}>{body}</View>
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={() => router.push(alert.link)}
      style={({ pressed }) => [...style, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  )
}

const Filter = ({ label, count, on, onPress }) => (
  <Pressable
    accessibilityRole="radio"
    accessibilityState={{ checked: on }}
    accessibilityLabel={`${label}, ${count}`}
    onPress={onPress}
    style={({ pressed }) => [styles.filter, on && styles.filterOn, pressed && !on && styles.filterPressed]}
  >
    <Text style={[styles.filterText, on && styles.filterTextOn]}>{label}</Text>
    <View style={[styles.count, on && styles.countOn]}>
      <Text style={[styles.countText, on && styles.countTextOn]}>{count}</Text>
    </View>
  </Pressable>
)

function Empty() {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name="notifications-outline" size={44} color={colors.accent} />
      </View>
      <Text accessibilityRole="header" style={styles.emptyTitle}>No alerts yet</Text>
      <Text style={styles.emptyText}>New notes, exams, results and answers from your teachers will show up here.</Text>
    </View>
  )
}

const styles = themed(() => ({
  pressed: { opacity: 0.7 },
  filters: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  filter: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingLeft: 16, paddingRight: 8,
    borderRadius: 12, borderWidth: 1, borderColor: colors.panel, backgroundColor: colors.panel,
  },
  filterOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  filterPressed: { backgroundColor: colors.accentSoft },
  filterText: { color: colors.ink, fontSize: 15, fontWeight: '500' },
  filterTextOn: { color: colors.onAccent, fontWeight: '600' },
  count: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.panel },
  countOn: { backgroundColor: colors.onAccent },
  countText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  countTextOn: { color: colors.accent },
  none: { color: colors.muted, fontSize: 15, marginTop: 24, textAlign: 'center' },
  group: { marginTop: 16 },
  groupName: { color: colors.muted, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 },
  card: {
    backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, overflow: 'hidden',
    boxShadow: [{ offsetX: 0, offsetY: 2, blurRadius: 8, color: 'rgba(27,35,48,0.08)' }],
  },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  alertNew: { backgroundColor: colors.highlight },
  line: { borderBottomWidth: 1, borderColor: colors.line },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
  message: { color: colors.ink, fontSize: 15, lineHeight: 21 },
  messageNew: { fontWeight: '700' },
  when: { color: colors.muted, fontSize: 13, marginTop: 3 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
  empty: { alignItems: 'center', paddingTop: 48, paddingHorizontal: 12, gap: 12 },
  emptyIcon: {
    width: 96, height: 96, borderRadius: 48, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 8,
  },
  emptyTitle: { color: colors.ink, fontSize: 22, fontWeight: '600' },
  emptyText: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' },
}))
