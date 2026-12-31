import Ionicons from '@expo/vector-icons/Ionicons'
import { Stack, router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Answer, { Bubble } from '../../../Answer'
import { api } from '../../../api'
import { useAction, useLoad } from '../../../hooks'
import { colors, themed } from '../../../theme'
import { ErrorText, Heading, Hint, Row, confirm, plural } from '../../../ui'

// Without a `chat` this is a new conversation, with the earlier ones listed below.
// A `q` (typed on the subject's page) is asked as soon as the screen opens.
export default function Ask() {
  const { id, chat, q } = useLocalSearchParams()
  const subject = useLoad(`/subjects/${id}`)
  const saved = useLoad(`/subjects/${id}/chats${chat ? `/${chat}` : ''}`)
  const [answered, setAnswered] = useState([]) // since this screen was opened
  const [question, setQuestion] = useState(q ?? '')
  const [waiting, setWaiting] = useState(null)
  const { run, busy, error } = useAction()
  const scroll = useRef(null)
  const scrolledTo = useRef(null)
  const { space, ...screen } = useBottomSpace()
  const asked = question.trim()

  const loaded = (chat && saved.data) || []
  const messages = [...loaded, ...answered.filter((a) => String(a.chat_id) === chat && !loaded.some((m) => m.id === a.id))]
  const earlier = chat || waiting ? [] : saved.data ?? []

  const ask = () => asked.length >= 3 && run(async () => {
    Keyboard.dismiss()
    setWaiting(asked)
    setQuestion('')
    try {
      const data = { question: asked, chat_id: chat ? Number(chat) : null }
      const item = await api('POST', `/subjects/${id}/ask`, { data })
      setAnswered((old) => [...old, item])
      if (!chat) router.setParams({ chat: String(item.chat_id) })
    } catch (problem) {
      setQuestion(asked)
      throw problem
    } finally {
      setWaiting(null)
    }
  })

  // Once only, and the parameter is dropped so that it isn't asked again.
  const sent = useRef(false)
  useEffect(() => {
    if (!q || sent.current) return
    sent.current = true
    router.setParams({ q: undefined })
    ask()
  }, [q]) // eslint-disable-line react-hooks/exhaustive-deps

  const startNew = () => router.setParams({ chat: undefined })

  const clear = () => confirm(
    'Clear this chat? It is removed from your history. Your teachers can still see the questions, without your name.',
    'Clear',
    () => run(async () => {
      await api('DELETE', `/subjects/${id}/chats/${chat}`)
      startNew()
    }),
  )

  return (
    <View {...screen} style={[styles.screen, { paddingBottom: space }]}>
      <Stack.Screen options={{ title: 'AI assistant', headerSubtitle: subject.data?.name }} />
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {messages.length === 0 && !waiting && (
          saved.data || saved.error
            ? <Hint>Ask anything from your notes. You can then ask follow-up questions, such as “Explain that with an example”.</Hint>
            : <ActivityIndicator size="large" color={colors.accent} />
        )}
        <ErrorText>{saved.error}</ErrorText>
        {messages.map((item, i) => (
          // Start reading at the newest question, not at the end of a long answer.
          <View
            key={item.id}
            onLayout={i === messages.length - 1
              ? ({ nativeEvent: { layout } }) => {
                // Only when it first appears: opening the comment box also changes its height.
                if (scrolledTo.current === item.id) return
                scrolledTo.current = item.id
                scroll.current?.scrollTo({ y: layout.y - 12 })
              }
              : undefined}
          >
            <Answer item={item} chat />
          </View>
        ))}
        {waiting && (
          <View onLayout={() => scroll.current?.scrollToEnd()}>
            <Bubble>{waiting}</Bubble>
            <View style={styles.thinking}>
              <ActivityIndicator size="small" color={colors.accent} />
              <Text style={styles.thinkingText}>Reading the notes…</Text>
            </View>
          </View>
        )}
        <ErrorText>{error}</ErrorText>
        {chat && !busy && (
          <View style={styles.chips}>
            <Chip icon="add" label="New chat" onPress={startNew} />
            <Chip icon="trash-outline" label="Clear chat" onPress={clear} />
          </View>
        )}
        {earlier.length > 0 && <Heading>Earlier chats</Heading>}
        {earlier.map((c) => (
          <Row
            key={c.id}
            title={c.title}
            detail={[
              new Date(c.last_used).toLocaleDateString(),
              plural(c.questions, 'question'),
              c.corrected && 'answered by your teacher',
            ].filter(Boolean).join(' · ')}
            to={`/subject/${id}/ask?chat=${c.id}`}
          />
        ))}
      </ScrollView>
      <View style={styles.bar}>
        <TextInput
          accessibilityLabel="Your question"
          placeholder={chat ? 'Ask a follow-up question' : 'Ask a question'}
          placeholderTextColor={colors.muted}
          multiline
          maxLength={2000}
          returnKeyType="send"
          submitBehavior="blurAndSubmit"
          blurOnSubmit // the same, for browsers
          onSubmitEditing={ask}
          value={question}
          onChangeText={setQuestion}
          style={styles.input}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: busy || asked.length < 3 }}
          disabled={busy || asked.length < 3}
          onPress={ask}
          style={({ pressed }) => [styles.send, (busy || asked.length < 3 || pressed) && styles.sendOff]}
        >
          <Ionicons name="arrow-up" size={22} color={colors.onAccent} />
        </Pressable>
      </View>
    </View>
  )
}

const Chip = ({ icon, label, onPress }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}>
    <Ionicons name={icon} size={16} color={colors.accent} />
    <Text style={styles.chipText}>{label}</Text>
  </Pressable>
)

// Keeps the bottom of a screen above the keyboard. Android sometimes shrinks the screen itself and sometimes
// doesn't, so this measures how much the keyboard really covers.
function useBottomSpace() {
  const { top, bottom } = useSafeAreaInsets()
  const ref = useRef(null)
  const [keyboardTop, setKeyboardTop] = useState(null)
  const [screenEnd, setScreenEnd] = useState(0)
  const onLayout = () => ref.current?.measureInWindow((x, y, width, height) => setScreenEnd(y + height))
  useEffect(() => {
    const ios = Platform.OS === 'ios'
    const listeners = [
      Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', ({ endCoordinates }) => {
        setKeyboardTop(endCoordinates.screenY)
        onLayout()
      }),
      Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardTop(null)),
    ]
    return () => listeners.forEach((l) => l.remove())
  }, [])
  // Android measures the screen from below the status bar, but the keyboard from the very top.
  const covered = screenEnd + (Platform.OS === 'android' ? top : 0) - keyboardTop
  return { ref, onLayout, space: keyboardTop === null ? bottom : Math.max(0, covered) }
}

const styles = themed(() => ({
  screen: { flex: 1 },
  content: { padding: 16, width: '100%', maxWidth: 720, alignSelf: 'center' },
  bar: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, width: '100%', maxWidth: 720, alignSelf: 'center',
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line, backgroundColor: colors.card,
  },
  input: {
    flex: 1, minHeight: 48, maxHeight: 130, borderRadius: 24, paddingHorizontal: 18,
    paddingVertical: 12, fontSize: 16, color: colors.ink, backgroundColor: colors.panel,
  },
  send: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  sendOff: { opacity: 0.4 },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  thinkingText: { color: colors.muted, fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 20,
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card,
  },
  chipPressed: { backgroundColor: colors.accentSoft },
  chipText: { color: colors.accent, fontSize: 14, fontWeight: '600' },
}))
