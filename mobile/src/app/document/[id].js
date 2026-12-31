import Ionicons from '@expo/vector-icons/Ionicons'
import { Image } from 'expo-image'
import { Stack, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { fileSource } from '../../api'
import { download } from '../../download'
import { useAction, useLoad } from '../../hooks'
import { colors, themed } from '../../theme'
import { ErrorText } from '../../ui'

const A4 = 210 / 297

export default function DocumentPage() {
  const { id, page: firstPage } = useLocalSearchParams()
  const { data: document, error: loadError } = useLoad(`/documents/${id}`)
  const [page, setPage] = useState(Number(firstPage) || 1)
  const [status, setStatus] = useState('loading')
  const [shape, setShape] = useState(A4)
  const [zoomed, setZoomed] = useState(false)
  const { width: screenWidth } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const { run, busy, error } = useAction()
  const width = Math.min(screenWidth, 900) * (zoomed ? 2 : 1)

  function turnTo(next) {
    setStatus('loading')
    setPage(next)
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: document?.title ?? '' }} />
      <ScrollView style={styles.page} key={page}>
        <ScrollView horizontal contentContainerStyle={styles.centre}>
          <Image
            accessibilityLabel={`Page ${page}`}
            source={fileSource(`/documents/${id}/pages/${page}`)}
            style={{ width, height: width / shape }}
            onLoad={({ source }) => {
              if (source?.width && source?.height) setShape(source.width / source.height)
              setStatus('ready')
            }}
            onError={() => setStatus('failed')}
          />
        </ScrollView>
      </ScrollView>
      {status === 'loading' && <ActivityIndicator style={styles.overlay} size="large" color={colors.accent} />}
      {status === 'failed' && <Text style={[styles.overlay, styles.error]}>{loadError ?? "This page couldn't be opened."}</Text>}
      <View style={[styles.bar, { paddingBottom: 10 + insets.bottom }]}>
        <ErrorText>{error}</ErrorText>
        <View style={styles.buttons}>
          <Round icon={zoomed ? 'contract-outline' : 'expand-outline'} label={zoomed ? 'Fit to screen' : 'Zoom in'} onPress={() => setZoomed(!zoomed)} />
          <View style={styles.pager}>
            <Round icon="chevron-back" label="Previous page" onPress={() => turnTo(page - 1)} disabled={page <= 1} filled />
            <Text style={styles.count} accessibilityLabel={`Page ${page}${document ? ` of ${document.page_count}` : ''}`}>
              {page}{document ? ` / ${document.page_count}` : ''}
            </Text>
            <Round icon="chevron-forward" label="Next page" onPress={() => turnTo(page + 1)} disabled={!document || page >= document.page_count} filled />
          </View>
          {busy
            ? <ActivityIndicator style={styles.round} color={colors.accent} />
            : <Round icon="download-outline" label="Download" onPress={() => run(() => download(document))} disabled={!document} />}
        </View>
      </View>
    </View>
  )
}

const Round = ({ icon, label, onPress, disabled, filled }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityState={{ disabled }}
    disabled={disabled}
    onPress={onPress}
    style={({ pressed }) => [styles.round, filled && styles.roundFilled, (disabled || pressed) && styles.off]}
  >
    <Ionicons name={icon} size={22} color={filled ? colors.onAccent : colors.ink} />
  </Pressable>
)

const styles = themed(() => ({
  screen: { flex: 1 },
  page: { backgroundColor: colors.panel },
  centre: { flexGrow: 1, justifyContent: 'center' },
  overlay: { position: 'absolute', top: 120, alignSelf: 'center' },
  error: { color: colors.error, fontSize: 16 },
  bar: { paddingHorizontal: 16, paddingTop: 10, gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line, backgroundColor: colors.card },
  buttons: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pager: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.panel },
  roundFilled: { backgroundColor: colors.accent },
  off: { opacity: 0.4 },
  count: { color: colors.ink, fontSize: 16, fontWeight: '600', minWidth: 64, textAlign: 'center', fontVariant: ['tabular-nums'] },
}))
