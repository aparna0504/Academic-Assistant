// The pieces every screen is built from.
import Ionicons from '@expo/vector-icons/Ionicons'
import { Stack, router } from 'expo-router'
import { createContext, use, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator, Alert, Keyboard, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors, themed } from './theme'

// The text box being typed in, so that its screen can keep it visible.
const ActiveBox = createContext({})

// `waitFor` is what useLoad returned. The children appear once it has data.
// `onRefresh` lets the person pull the screen down to load it again.
// `hero` goes above the rest, from edge to edge.
export function Screen({ title, waitFor, onRefresh, hero, children }) {
  const insets = useSafeAreaInsets()
  const scroll = useRef(null)
  const offset = useRef(0)
  const content = useRef(null)
  const activeBox = useRef(null)
  const hasHeader = title !== undefined
  const [refreshing, setRefreshing] = useState(false)
  async function refresh() {
    setRefreshing(true)
    try { await onRefresh() } finally { setRefreshing(false) }
  }

  // On Android, screens with a header let the keyboard cover the box being typed in. Other screens scroll to it.
  useEffect(() => {
    if (Platform.OS !== 'android' || !hasHeader) return undefined
    const listener = Keyboard.addListener('keyboardDidShow', ({ endCoordinates }) => {
      const showBox = () => {
        const box = activeBox.current
        if (!box?.isFocused() || !Keyboard.isVisible()) return
        scroll.current?.measure((_, __, ___, screenHeight) => {
          box.measureLayout(content.current, (x, top, width, height) => {
            const target = top + height + 32 - (screenHeight - endCoordinates.height - insets.bottom)
            if (target > offset.current) scroll.current?.scrollTo({ y: target })
          })
        })
      }
      // Slower phones take a while to make room for the keyboard, and can't scroll far enough before that.
      for (const delay of [300, 1000, 2000]) setTimeout(showBox, delay)
    })
    return () => listener.remove()
  }, [hasHeader, insets.bottom])

  return (
    <ScrollView
      ref={scroll}
      onScroll={(event) => { offset.current = event.nativeEvent.contentOffset.y }}
      scrollEventThrottle={16}
      refreshControl={onRefresh && <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.accent]} />}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: 16 + insets.bottom }}
    >
      {hasHeader && <Stack.Screen options={{ title }} />}
      <View ref={content}>
        {hero}
        <View style={styles.screen}>
          <ErrorText>{waitFor?.error}</ErrorText>
          <ActiveBox value={activeBox}>
            {waitFor && !waitFor.data ? !waitFor.error && <ActivityIndicator size="large" color={colors.accent} /> : children}
          </ActiveBox>
        </View>
      </View>
    </ScrollView>
  )
}

export const Heading = ({ children }) => <Text accessibilityRole="header" style={styles.heading}>{children}</Text>
export const Body = ({ children }) => <Text style={styles.body}>{children}</Text>
export const Hint = ({ children }) => <Text style={styles.hint}>{children}</Text>
export const ErrorText = ({ children }) =>
  children ? <Text accessibilityRole="alert" style={styles.error}>{children}</Text> : null
// Holds what opens under a row.
export const Panel = ({ children }) => <View style={styles.panel}>{children}</View>
export const Buttons = ({ children }) => <View style={styles.buttons}>{children}</View>

export function Field({ label, style, onFocus, onBlur, ...input }) {
  const box = useRef(null)
  const activeBox = use(ActiveBox)
  const [focused, setFocused] = useState(false)
  return (
    <View style={styles.field}>
      <Text style={[styles.label, focused && styles.labelFocused]}>{label}</Text>
      <TextInput
        ref={box}
        onFocus={(event) => { activeBox.current = box.current; setFocused(true); onFocus?.(event) }}
        onBlur={(event) => { setFocused(false); onBlur?.(event) }}
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        style={[styles.input, focused && styles.inputFocused, input.multiline && styles.tall, style]}
        {...input}
      />
    </View>
  )
}

// Pick one option, or several when `value` is a list. `stacked` gives each option its own line, as a card.
export function Choices({ label, options, value, onChange, stacked }) {
  const several = Array.isArray(value)
  const isChosen = (option) => (several ? value.includes(option) : value === option)
  function choose(option) {
    if (!several) onChange(option)
    else onChange(isChosen(option) ? value.filter((v) => v !== option) : [...value, option])
  }
  const mark = (chosen) => {
    if (several) return chosen ? 'checkbox' : 'square-outline'
    return chosen ? 'radio-button-on' : 'radio-button-off'
  }
  return (
    <View style={styles.field}>
      {label && <Text style={styles.label}>{label}</Text>}
      <View style={stacked ? styles.stacked : styles.choices} accessibilityRole={several ? undefined : 'radiogroup'}>
        {options.map((option) => {
          const chosen = isChosen(option.value)
          return (
            <Pressable
              key={String(option.value)}
              accessibilityRole={several ? 'checkbox' : 'radio'}
              accessibilityState={{ checked: chosen }}
              aria-checked={chosen}
              onPress={() => choose(option.value)}
              style={({ pressed }) => [
                stacked ? styles.option : styles.choice,
                chosen && (stacked ? styles.optionChosen : styles.chosen),
                pressed && !chosen && styles.choicePressed,
              ]}
            >
              {stacked
                ? <Ionicons name={mark(chosen)} size={22} color={chosen ? colors.accent : colors.muted} />
                : null}
              <Text style={[stacked ? styles.optionText : styles.choiceText, chosen && (stacked ? styles.optionTextChosen : styles.chosenText)]}>
                {option.label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

// One item in a list, shown as a card. With `to` or `onPress` it can be tapped.
// `icon` puts an icon before it, and `art` any picture; `children` (such as buttons) sit beside it, or below when there isn't room.
export function Row({ title, detail, to, onPress, bold, icon, art, children }) {
  const action = to ? () => router.push(to) : onPress
  const text = (
    <>
      <Text style={[styles.rowTitle, action && styles.rowLink, bold && styles.rowBold]}>{title}</Text>
      {detail ? <Text style={styles.rowDetail}>{detail}</Text> : null}
    </>
  )
  const lead = art ?? (icon && (
    <View style={styles.rowIcon}>
      <Ionicons name={icon} size={22} color={colors.accent} />
    </View>
  ))
  return (
    <View style={styles.row}>
      {action
        ? (
          <Pressable
            accessibilityRole={to ? 'link' : 'button'}
            onPress={action}
            style={({ pressed }) => [styles.rowMain, pressed && styles.rowPressed]}
          >
            {lead}
            <View style={styles.rowText}>{text}</View>
            {!children && <View style={styles.rowGo}><Ionicons name="arrow-forward" size={16} color={colors.onAccent} /></View>}
          </Pressable>
        )
        : <View style={styles.rowMain}>{lead}<View style={styles.rowText}>{text}</View></View>}
      {children ? <View style={styles.rowActions}>{children}</View> : null}
    </View>
  )
}

// Horizontal bars. Each row is { key, label, value, text }, and bars are drawn against `max`.
export function Bars({ rows, max = 100 }) {
  if (rows.length === 0) return null
  return <View style={styles.chart}>{rows.map((row) => (
    <View key={row.key ?? row.label} style={styles.barRow} accessible accessibilityLabel={`${row.label}: ${row.text}`}>
      <View style={styles.barLabels}>
        <Text style={styles.barLabel}>{row.label}</Text>
        <Text style={styles.barValue}>{row.text}</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.bar, { width: `${max ? (100 * (row.value ?? 0)) / max : 0}%` }]} />
      </View>
    </View>
  ))}</View>
}

// Numbers shown as tiles, two to a line. Each item is { label, value, icon }.
export const Stats = ({ items }) => (
  <View style={styles.stats}>
    {items.map(({ label, value, icon }) => (
      <View key={label} style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
        {icon && (
          <View style={styles.rowIcon}>
            <Ionicons name={icon} size={20} color={colors.accent} />
          </View>
        )}
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
      </View>
    ))}
  </View>
)

export const DayBars = ({ days }) => (
  <Bars
    max={Math.max(...days.map((d) => d.count))}
    rows={days.map((d) => ({
      label: new Date(`${d.day}T00:00`).toLocaleDateString(undefined, { weekday: 'long' }),
      value: d.count,
      text: String(d.count),
    }))}
  />
)

// Every topic with its score. Weak ones are also named in words, not only shown by a short bar.
export const TopicBars = ({ topics }) => (
  <Bars
    rows={topics.map((t) => ({
      key: t.id,
      label: t.name,
      value: t.percent,
      text: t.percent === null ? 'No scores yet' : `${t.percent}%${t.weak ? ', weak' : ''}`,
    }))}
  />
)

export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

export function confirm(message, yes, action) {
  if (Platform.OS === 'web') {
    if (window.confirm(message)) action()
    return
  }
  Alert.alert(message, undefined, [{ text: 'Cancel', style: 'cancel' }, { text: yes, onPress: action }])
}

const shadow = { boxShadow: [{ offsetX: 0, offsetY: 2, blurRadius: 10, color: 'rgba(20,32,26,0.07)' }] }

const styles = themed(() => ({
  screen: { padding: 16, width: '100%', maxWidth: 720, alignSelf: 'center' },
  heading: { color: colors.ink, fontSize: 18, fontWeight: '700', marginTop: 24, marginBottom: 12 },
  body: { color: colors.ink, fontSize: 16, lineHeight: 24, marginBottom: 8 },
  hint: { color: colors.muted, fontSize: 15, lineHeight: 22, marginVertical: 8 },
  error: {
    color: colors.error, fontSize: 15, lineHeight: 22, marginVertical: 8, padding: 12, borderRadius: 12, backgroundColor: colors.errorSoft, overflow: 'hidden',
  },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 10 },
  panel: {
    padding: 14, marginBottom: 10, borderRadius: 16, backgroundColor: colors.inset, borderWidth: 1, borderColor: colors.line,
  },
  field: { marginBottom: 16 },
  label: { color: colors.ink, fontSize: 14, fontWeight: '600', marginBottom: 6 },
  labelFocused: { color: colors.accent },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13,
    fontSize: 16, color: colors.ink, backgroundColor: colors.card,
  },
  inputFocused: { borderColor: colors.accent, borderWidth: 2, paddingHorizontal: 13, paddingVertical: 12 },
  tall: { minHeight: 100, textAlignVertical: 'top' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stacked: { gap: 10 },
  choice: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, borderWidth: 1, borderColor: colors.panel,
    borderRadius: 12, paddingVertical: 8, paddingHorizontal: 16, maxWidth: '100%', backgroundColor: colors.panel,
  },
  chosen: { backgroundColor: colors.accent, borderColor: colors.accent },
  choicePressed: { backgroundColor: colors.accentSoft },
  choiceText: { color: colors.ink, fontSize: 15, flexShrink: 1 },
  chosenText: { color: colors.onAccent, fontWeight: '600' },
  option: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card,
  },
  optionChosen: { borderColor: colors.accent, borderWidth: 2, padding: 13, backgroundColor: colors.highlight },
  optionText: { color: colors.ink, fontSize: 16, lineHeight: 22, flex: 1 },
  optionTextChosen: { fontWeight: '600' },
  row: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, marginBottom: 10,
    borderRadius: 16, backgroundColor: colors.card, ...shadow,
  },
  rowGo: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  rowMain: { flexGrow: 1, flexBasis: 200, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 16 },
  rowPressed: { backgroundColor: colors.panel },
  rowIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1 },
  rowTitle: { color: colors.ink, fontSize: 16, lineHeight: 22 },
  rowLink: { fontWeight: '600' },
  rowBold: { fontWeight: '700' },
  rowDetail: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 2 },
  rowActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14, paddingVertical: 10, marginLeft: 'auto' },
  chart: { padding: 16, paddingBottom: 2, marginBottom: 10, borderRadius: 16, backgroundColor: colors.card, ...shadow },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 10 },
  stat: {
    flexGrow: 1, flexBasis: '45%', gap: 6, padding: 14, borderRadius: 16, backgroundColor: colors.card, ...shadow,
  },
  statValue: { color: colors.ink, fontSize: 26, fontWeight: '700' },
  statLabel: { color: colors.muted, fontSize: 14 },
  barRow: { marginBottom: 14 },
  barLabels: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginBottom: 6 },
  barLabel: { color: colors.ink, fontSize: 15, flexShrink: 1 },
  barValue: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
}))
