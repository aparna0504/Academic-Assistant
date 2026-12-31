// Faculty check the short answers of an exam: they mark what the AI hasn't, and change any mark they disagree with.
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import Button from '../../Button'
import { api } from '../../api'
import { useAction, useLoad } from '../../hooks'
import { colors, themed } from '../../theme'
import { Body, Buttons, ErrorText, Field, Hint, Screen, plural } from '../../ui'

export default function Marking() {
  const { id } = useLocalSearchParams()
  const marking = useLoad(`/quizzes/${id}/marking`)
  const { title = '', attempts = [] } = marking.data ?? {}
  const [open, setOpen] = useState(null) // an attempt's id
  const waiting = attempts.reduce((sum, a) => sum + a.waiting, 0)

  return (
    <Screen title={title ? `Marks: ${title}` : ''} waitFor={marking} onRefresh={marking.reload}>
      <Hint>
        {attempts.length === 0
          ? 'No student has handed this exam in yet.'
          : `${plural(attempts.length, 'student')} handed in · ${waiting ? `${plural(waiting, 'answer')} not marked yet` : 'everything is marked'}`}
      </Hint>
      <Hint>Multiple-choice answers are marked automatically. Here you can mark short answers, or change the AI's mark.</Hint>
      {attempts.map((attempt) => (
        <View key={attempt.id} style={styles.card}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open === attempt.id }}
            onPress={() => setOpen(open === attempt.id ? null : attempt.id)}
            style={({ pressed }) => [styles.head, pressed && styles.pressed]}
          >
            <View style={styles.headText}>
              <Text style={styles.name}>{attempt.name}{attempt.register_number ? ` · ${attempt.register_number}` : ''}</Text>
              <Text style={styles.detail}>
                {attempt.score ?? 0} / {attempt.total}
                {attempt.waiting ? ` · ${plural(attempt.waiting, 'answer')} to mark` : ''}
              </Text>
            </View>
            {attempt.waiting > 0 && <View style={styles.dot} />}
            <Ionicons name={open === attempt.id ? 'chevron-up' : 'chevron-down'} size={20} color={colors.muted} />
          </Pressable>
          {open === attempt.id && (
            <View style={styles.body}>
              {attempt.answers.length === 0 && <Hint>This exam has no short-answer questions.</Hint>}
              {attempt.answers.map((answer) => (
                <AnswerMark key={answer.question_id} quizId={id} attemptId={attempt.id} answer={answer} onSaved={marking.reload} />
              ))}
            </View>
          )}
        </View>
      ))}
    </Screen>
  )
}

function AnswerMark({ quizId, attemptId, answer, onSaved }) {
  const [score, setScore] = useState(answer.score === null ? '' : String(answer.score))
  const [feedback, setFeedback] = useState(answer.feedback ?? '')
  const { run, busy, error } = useAction()
  const [saved, setSaved] = useState(false)
  const value = Number(score)
  const valid = score.trim() !== '' && value >= 0 && value <= answer.marks && (value * 2) % 1 === 0

  const save = () => run(async () => {
    await api('PUT', `/quizzes/${quizId}/attempts/${attemptId}/answers/${answer.question_id}/mark`, { data: { score: value, feedback } })
    setSaved(true)
    await onSaved()
  })

  const by = answer.score === null ? 'Not marked yet' : answer.marked_by ? `Marked by ${answer.marked_by}` : 'Marked by the AI'
  return (
    <View style={styles.answer}>
      <Text style={styles.question}>{answer.question}</Text>
      <Text style={styles.label}>Student's answer</Text>
      <Body>{answer.response.trim() || 'No answer'}</Body>
      <Text style={styles.label}>Answer key</Text>
      <Body>{answer.answer}</Body>
      <Hint>{by} · out of {plural(answer.marks, 'mark')}</Hint>
      <Field
        label={`Marks (0 to ${answer.marks}, halves allowed)`}
        value={score}
        onChangeText={(text) => { setScore(text); setSaved(false) }}
        keyboardType="decimal-pad"
      />
      <Field label="Feedback for the student (optional)" multiline value={feedback} onChangeText={(text) => { setFeedback(text); setSaved(false) }} />
      <ErrorText>{error}</ErrorText>
      <Buttons>
        <Button title={saved ? 'Saved' : 'Save mark'} onPress={save} disabled={busy || !valid || saved} />
      </Buttons>
    </View>
  )
}

const styles = themed(() => ({
  card: {
    backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, marginTop: 12, overflow: 'hidden',
    boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 6, color: 'rgba(28,42,34,0.07)' }],
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
  pressed: { backgroundColor: colors.panel },
  headText: { flex: 1, gap: 2 },
  name: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  detail: { color: colors.muted, fontSize: 14 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.champagne, borderWidth: 1, borderColor: colors.border },
  body: { borderTopWidth: 1, borderColor: colors.line, paddingHorizontal: 16, backgroundColor: colors.page },
  answer: { paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.line },
  question: { color: colors.ink, fontSize: 16, fontWeight: '600', lineHeight: 22, marginBottom: 4 },
  label: { color: colors.accent, fontSize: 13, fontWeight: '700', marginTop: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
}))
