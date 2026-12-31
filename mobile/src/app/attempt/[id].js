import Ionicons from '@expo/vector-icons/Ionicons'
import { Stack, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Button from '../../Button'
import { api } from '../../api'
import { useAction } from '../../hooks'
import { colors, themed } from '../../theme'
import { scoreText } from '../../Quizzes'
import { Body, Buttons, Choices, ErrorText, Field, Hint, Screen, confirm, plural } from '../../ui'

// A quiz being taken, or its result once it has been handed in.
export default function Attempt() {
  const { id } = useLocalSearchParams()
  const [attempt, setAttempt] = useState({})
  const load = useCallback(async () => {
    try {
      setAttempt({ data: await api('GET', `/attempts/${id}`) })
    } catch (error) {
      setAttempt((old) => ({ ...old, error: error.message }))
    }
  }, [id])
  useEffect(() => { load() }, [load])

  return (
    <Screen title={attempt.data?.title ?? ''} waitFor={attempt}>
      {attempt.data?.submitted === false && <Paper key={id} attempt={attempt.data} onDone={load} />}
      {attempt.data?.submitted && <Result attempt={attempt.data} />}
    </Screen>
  )
}

function Paper({ attempt, onDone }) {
  const [answers, setAnswers] = useState(() => Object.fromEntries(attempt.questions.map((q) => [q.id, q.response])))
  const [saveError, setSaveError] = useState(null)
  const [shown, setShown] = useState(0) // the question on screen
  const { run, busy, error } = useAction()
  const unsaved = useRef({})
  const saving = useRef(Promise.resolve())
  const timer = useRef(null)

  // Saves run one after another, so an older answer can never overwrite a newer one.
  const save = useCallback(() => {
    clearTimeout(timer.current)
    saving.current = saving.current.then(async () => {
      for (const [questionId, response] of Object.entries(unsaved.current)) {
        await api('PUT', `/attempts/${attempt.id}/answers/${questionId}`, { data: { response } })
        if (unsaved.current[questionId] === response) delete unsaved.current[questionId]
      }
      setSaveError(null)
      return true
    }).catch((problem) => {
      setSaveError(`Not saved yet: ${problem.message}`)
      clearTimeout(timer.current)
      timer.current = setTimeout(save, 5000)
      return false
    })
    return saving.current
  }, [attempt.id])

  // Leaving the screen saves whatever was typed last.
  useEffect(() => () => { save().then(() => clearTimeout(timer.current)) }, [save])

  function answer(question, response) {
    setAnswers((old) => ({ ...old, [question.id]: response }))
    unsaved.current[question.id] = response
    clearTimeout(timer.current)
    timer.current = setTimeout(save, question.options ? 0 : 1000)
  }

  const handIn = () => run(async () => {
    if (!await save()) throw new Error("Your last answers couldn't be saved. Check your connection and try again.")
    await api('POST', `/attempts/${attempt.id}/submit`)
    await onDone()
  })
  const blank = Object.values(answers).filter((a) => !a.trim()).length
  const ask = () => confirm(blank ? `${plural(blank, 'question')} not answered. Hand in anyway?` : 'Hand in your answers?', 'Hand in', handIn)

  const { questions } = attempt
  const q = questions[shown]
  const last = shown === questions.length - 1

  return (
    <>
      <Countdown seconds={attempt.seconds_left} onEnd={onDone} />
      <Text style={styles.progress}>
        {questions.length - blank} of {plural(questions.length, 'question')} answered
      </Text>
      {/* One question at a time. The key gives each question its own answer box. */}
      <View key={q.id} style={styles.card}>
        <QuestionTop number={shown + 1} marks={q.marks} done={!!answers[q.id]?.trim()} />
        <Text accessibilityRole="header" style={styles.questionText}>{q.question}</Text>
        {q.options
          ? <Choices stacked options={q.options.map((o) => ({ value: o, label: o }))} value={answers[q.id]} onChange={(o) => answer(q, o)} />
          : <Field label="Your answer" multiline maxLength={5000} value={answers[q.id]} onChangeText={(text) => answer(q, text)} />}
      </View>
      <ErrorText>{saveError}</ErrorText>
      <ErrorText>{error}</ErrorText>
      <View style={styles.steps}>
        <View style={styles.step}>{shown > 0 && <Button quiet title="Previous" onPress={() => setShown(shown - 1)} />}</View>
        <View style={styles.step}>
          {last
            ? <Button title={busy ? 'Handing in…' : 'Hand in'} onPress={ask} disabled={busy} />
            : <Button title="Next" onPress={() => setShown(shown + 1)} />}
        </View>
      </View>
      <Text style={styles.jumpLabel}>Go to a question</Text>
      <View style={styles.jumps}>
        {questions.map((question, i) => {
          const done = Boolean(answers[question.id]?.trim())
          return (
            <Pressable
              key={question.id}
              accessibilityRole="button"
              accessibilityLabel={`Question ${i + 1}, ${done ? 'answered' : 'not answered'}`}
              accessibilityState={{ selected: i === shown }}
              onPress={() => setShown(i)}
              style={[styles.jump, done && styles.jumpDone, i === shown && styles.jumpCurrent]}
            >
              <Text style={[styles.jumpText, done && styles.jumpTextDone]}>{i + 1}</Text>
            </Pressable>
          )
        })}
      </View>
      <Hint>Filled circles are answered.</Hint>
      {!last && <Buttons><Button quiet title="Hand in now" onPress={ask} disabled={busy} /></Buttons>}
    </>
  )
}

// Shown in the header, so it stays visible while scrolling.
function Countdown({ seconds, onEnd }) {
  const [end] = useState(() => Date.now() + seconds * 1000)
  const [left, setLeft] = useState(seconds)

  useEffect(() => {
    const tick = setInterval(() => setLeft(Math.ceil((end - Date.now()) / 1000)), 1000)
    return () => clearInterval(tick)
  }, [end])

  // A second late, so that the server agrees the time is up. Tries again if the phone is offline.
  const over = left < 0 && left % 5 === -1
  useEffect(() => { if (over) onEnd() }, [over, onEnd])

  const shown = Math.max(left, 0)
  const text = `${Math.floor(shown / 60)}:${String(shown % 60).padStart(2, '0')}`
  const late = shown < 60
  return (
    <Stack.Screen
      options={{
        headerRight: () => (
          <View accessible accessibilityLabel={`${text} left`} style={[styles.clock, late && styles.clockLate]}>
            <Ionicons name="time-outline" size={18} color={late ? colors.error : colors.accent} />
            <Text style={[styles.clockText, late && styles.clockTextLate]}>{text}</Text>
          </View>
        ),
      }}
    />
  )
}

const QuestionTop = ({ number, marks, done, right }) => (
  <View style={styles.questionTop}>
    <View style={[styles.number, done && styles.numberDone, right === true && styles.numberRight, right === false && styles.numberWrong]}>
      {right === true || right === false
        ? <Ionicons name={right ? 'checkmark' : 'close'} size={16} color={colors.onStatus} />
        : <Text style={[styles.numberText, done && styles.numberTextDone]}>{number}</Text>}
    </View>
    <Text style={styles.questionLabel}>Question {number}</Text>
    <View style={styles.marks}><Text style={styles.marksText}>{plural(marks, 'mark')}</Text></View>
  </View>
)

function Result({ attempt }) {
  const { score, marked, total, show_answers: showAnswers, questions } = attempt
  const done = marked === total
  return (
    <>
      <Stack.Screen options={{ headerRight: undefined }} />
      {/* The score shows as soon as it is handed in. Exam answers wait until the exam closes. */}
      <View style={styles.result}>
        <Ionicons name={done ? 'trophy' : 'checkmark-done'} size={36} color="#fff" />
        {done && (
          <>
            <Text style={styles.resultScore}>{score ?? 0} / {total}</Text>
            <Text style={styles.resultText}>{total ? `${Math.round((100 * (score ?? 0)) / total)}%` : ''}</Text>
          </>
        )}
        {!done && <Text style={styles.resultTitle}>{scoreText(attempt)}</Text>}
        {!done && <Text style={styles.resultText}>Short answers are marked by the AI or your teacher. Open this page again later.</Text>}
        {!showAnswers && <Text style={styles.resultText}>You can check the correct answers here after your teacher closes the exam.</Text>}
      </View>
      {questions.map((q, i) => {
        const right = showAnswers && q.score !== null ? q.score >= q.marks : undefined
        return (
          <View key={q.id} style={styles.card}>
            <QuestionTop number={i + 1} marks={q.marks} right={right} />
            <Text accessibilityRole="header" style={styles.questionText}>{q.question}</Text>
            <Answered label="Your answer" text={q.response || 'No answer'} tone={right === false ? 'wrong' : right ? 'right' : undefined} />
            {showAnswers && <Answered label={q.options ? 'Correct answer' : 'Model answer'} text={q.answer} tone="right" />}
            {q.feedback && <Body>{q.feedback}</Body>}
            {showAnswers && <Hint>{q.score === null ? 'Not marked yet' : `${q.score} out of ${plural(q.marks, 'mark')}${q.teacher_marked ? ' · marked by your teacher' : ''}`}</Hint>}
          </View>
        )
      })}
    </>
  )
}

const Answered = ({ label, text, tone }) => (
  <View style={[styles.answered, tone === 'right' && styles.answeredRight, tone === 'wrong' && styles.answeredWrong]}>
    <Text style={styles.answeredLabel}>{label}</Text>
    <Text style={styles.answeredText}>{text}</Text>
  </View>
)

const styles = themed(() => ({
  progress: { color: colors.muted, fontSize: 14, fontWeight: '600', marginBottom: 12 },
  card: {
    backgroundColor: colors.card, borderRadius: 16, padding: 16, marginBottom: 14,
    boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 6, color: 'rgba(27,35,48,0.07)' }],
  },
  questionTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  number: {
    width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.border,
  },
  numberDone: { backgroundColor: colors.accent, borderColor: colors.accent },
  numberRight: { backgroundColor: colors.good, borderColor: colors.good },
  numberWrong: { backgroundColor: colors.error, borderColor: colors.error },
  numberText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  numberTextDone: { color: colors.onAccent },
  questionLabel: { flex: 1, color: colors.muted, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  marks: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: colors.panel },
  marksText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  questionText: { color: colors.ink, fontSize: 17, lineHeight: 25, fontWeight: '600', marginBottom: 14 },
  clock: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: colors.accentSoft,
  },
  clockLate: { backgroundColor: colors.errorSoft },
  clockText: { color: colors.accent, fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  clockTextLate: { color: colors.error },
  result: { alignItems: 'center', gap: 6, padding: 24, borderRadius: 20, backgroundColor: colors.hero, marginBottom: 16 },
  resultScore: { color: '#fff', fontSize: 40, fontWeight: '700' },
  resultTitle: { color: '#fff', fontSize: 22, fontWeight: '700' },
  resultText: { color: 'rgba(255,255,255,0.9)', fontSize: 16, textAlign: 'center', lineHeight: 22 },
  answered: { borderRadius: 12, padding: 12, marginBottom: 8, backgroundColor: colors.panel },
  answeredRight: { backgroundColor: colors.goodSoft },
  answeredWrong: { backgroundColor: colors.errorSoft },
  answeredLabel: { color: colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 },
  answeredText: { color: colors.ink, fontSize: 15, lineHeight: 22 },
  steps: { flexDirection: 'row', gap: 10, marginVertical: 8 },
  step: { flex: 1 },
  jumpLabel: { color: colors.muted, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 16, marginBottom: 10 },
  jumps: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  jump: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.border,
  },
  jumpDone: { backgroundColor: colors.accent, borderColor: colors.accent },
  jumpCurrent: { borderColor: colors.ink, borderWidth: 3 },
  jumpText: { color: colors.muted, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  jumpTextDone: { color: colors.onAccent },
}))
