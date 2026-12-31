import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import { useState } from 'react'
import { Linking, Pressable, Text, View } from 'react-native'
import Button from './Button'
import Markdown from './Markdown'
import { api } from './api'
import { useAction } from './hooks'
import { colors, themed } from './theme'
import { Buttons, ErrorText, Field, Hint } from './ui'

const openPage = (source) =>
  router.push({ pathname: '/document/[id]', params: { id: source.document_id, page: source.page } })

export const Bubble = ({ children }) => <Text style={styles.bubble}>{children}</Text>

// One question with its answer and the pages it came from. `chat` shows it as a conversation, with buttons to rate it.
export default function Answer({ item, chat }) {
  const { question, answer, correction, sources } = item

  // The backend marks citations as links to #source-1, #source-2, ...
  function openLink(href) {
    const source = sources.find((s) => href === `#source-${s.number}`)
    if (source) openPage(source)
    else Linking.openURL(href).catch(() => {})
  }

  return (
    <View style={[styles.answer, chat && styles.inChat]}>
      {chat ? <Bubble>{question}</Bubble> : <Text style={styles.question}>{question}</Text>}
      <ErrorText>{item.error}</ErrorText>
      {correction && (
        <View style={styles.correction}>
          <Label icon="school" color={colors.good}>Your teacher's answer</Label>
          <Markdown onLink={openLink}>{correction}</Markdown>
        </View>
      )}
      {answer && (
        <View style={chat && styles.reply}>
          <Label icon="sparkles" color={colors.accent}>{correction ? "The AI's answer" : 'AI assistant'}</Label>
          <Markdown onLink={openLink}>{answer}</Markdown>
        </View>
      )}
      {sources.length > 0 && (
        <Label icon="document-text" color={colors.muted}>{answer ? 'Sources' : 'Closest passages in your notes'}</Label>
      )}
      {sources.map((source) => (
        <Pressable
          key={source.number}
          accessibilityRole="link"
          accessibilityLabel={`Source ${source.number}: ${source.title}, page ${source.page}`}
          onPress={() => openPage(source)}
          style={({ pressed }) => [styles.source, pressed && styles.pressed]}
        >
          <View style={styles.sourceTop}>
            <View style={styles.number}><Text style={styles.numberText}>{source.number}</Text></View>
            <Text style={styles.title} numberOfLines={1}>{source.title}</Text>
            <View style={styles.page}><Text style={styles.pageText}>p. {source.page}</Text></View>
          </View>
          {source.quotes.map((quote) => <Text key={quote} numberOfLines={6} style={styles.quote}>{quote}</Text>)}
        </Pressable>
      ))}
      {chat && <Rating item={item} />}
    </View>
  )
}

const Label = ({ icon, color, children }) => (
  <View style={styles.label}>
    <Ionicons name={icon} size={16} color={color} />
    <Text style={[styles.labelText, { color }]}>{children}</Text>
  </View>
)

function Rating({ item }) {
  const [saved, setSaved] = useState(item) // the rating and comment the backend has
  const [comment, setComment] = useState(null) // text while writing
  const { run, busy, error } = useAction()

  const send = (helpful, text) => run(async () => {
    await api('PUT', `/questions/${item.id}/feedback`, { data: { helpful, comment: text } })
    setSaved({ helpful, comment: text })
    setComment(text === null ? '' : null)
  })
  const sendComment = () => !busy && comment.trim() && send(saved.helpful, comment.trim())
  const button = (value, label, icon, spoken) => {
    const on = saved.helpful === value
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={spoken}
        onPress={() => !on && send(value, null)}
        style={({ pressed }) => [styles.rate, on && styles.rateOn, pressed && !on && styles.ratePressed]}
      >
        <Ionicons name={on ? icon : `${icon}-outline`} size={18} color={on ? colors.onAccent : colors.muted} />
        <Text style={[styles.rateText, on && styles.rateTextOn]}>{label}</Text>
      </Pressable>
    )
  }

  return (
    <>
      <View style={styles.rating}>
        <Text style={styles.ratingAsk}>Was this helpful?</Text>
        {button(true, 'Yes', 'thumbs-up', 'Helpful')}
        {button(false, 'No', 'thumbs-down', 'Not helpful')}
      </View>
      {comment !== null && (
        <>
          <Field
            label="Comment for your teacher (optional)"
            value={comment}
            onChangeText={setComment}
            maxLength={1000}
            returnKeyType="send"
            onSubmitEditing={sendComment}
          />
          <Buttons>
            <Button title="Send comment" onPress={sendComment} disabled={busy || !comment.trim()} />
            <Button quiet title="Skip" onPress={() => setComment(null)} />
          </Buttons>
        </>
      )}
      {saved.comment && <Hint>Your comment: {saved.comment}</Hint>}
      <ErrorText>{error}</ErrorText>
    </>
  )
}

const styles = themed(() => ({
  answer: { paddingVertical: 18, borderBottomWidth: 1, borderColor: colors.line },
  question: { color: colors.ink, fontSize: 18, lineHeight: 25, fontWeight: '700', marginBottom: 10 },
  inChat: { paddingTop: 0, paddingBottom: 24, borderBottomWidth: 0 },
  bubble: {
    alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: colors.accent, borderRadius: 20, borderBottomRightRadius: 6,
    paddingVertical: 10, paddingHorizontal: 14, color: colors.onAccent, fontSize: 16, lineHeight: 23, marginBottom: 14, overflow: 'hidden',
  },
  reply: {
    backgroundColor: colors.inset, borderRadius: 20, borderTopLeftRadius: 6, padding: 14, marginBottom: 14,
    borderWidth: 1, borderColor: colors.line,
  },
  correction: {
    backgroundColor: colors.goodSoft, borderRadius: 16, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: colors.goodLine,
  },
  label: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  labelText: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  pressed: { opacity: 0.7 },
  source: {
    backgroundColor: colors.card, borderRadius: 14, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: colors.line,
    boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 4, color: 'rgba(27,35,48,0.06)' }],
  },
  sourceTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  number: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  numberText: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  title: { flex: 1, color: colors.accent, fontSize: 15, fontWeight: '600' },
  page: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: colors.panel },
  pageText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  quote: { color: colors.ink, fontSize: 14, lineHeight: 20, marginTop: 8 },
  rating: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 6 },
  ratingAsk: { color: colors.muted, fontSize: 14, marginRight: 4 },
  rate: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 20,
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card,
  },
  rateOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  ratePressed: { backgroundColor: colors.accentSoft },
  rateText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  rateTextOn: { color: colors.onAccent },
}))
