import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Text, View } from 'react-native'
import Button from '../../Button'
import { api } from '../../api'
import { useAction, useLoad } from '../../hooks'
import { colors, themed } from '../../theme'
import { Body, Buttons, Choices, ErrorText, Field, Heading, Hint, Screen, confirm, plural } from '../../ui'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']
const STATE = { null: 'Not decided yet', true: 'Approved', false: 'Rejected, students will not see it' }

// Faculty check every question here before students can see the exam.
export default function QuizEditor() {
  const { id } = useLocalSearchParams()
  const quiz = useLoad(`/quizzes/${id}`)
  const { title = '', status, minutes, questions = [], subject_id: subjectId } = quiz.data ?? {}
  const [editing, setEditing] = useState(null) // a question's id, or 'new'
  const { run, busy, error } = useAction()
  const draft = status === 'draft'
  const approved = questions.filter((q) => q.approved)
  const undecided = questions.filter((q) => q.approved === null).length
  const marks = approved.reduce((sum, q) => sum + q.marks, 0)

  const setStatus = (next) => run(async () => {
    await api('PUT', `/quizzes/${id}/status`, { data: { status: next } })
    await quiz.reload()
  })
  const publish = () => confirm('Publish this exam? Students can start it at once, and it can no longer be changed.', 'Publish', () => setStatus('published'))
  const close = () => confirm('Close this exam? Unfinished attempts are handed in, and students see their results.', 'Close exam', () => setStatus('closed'))
  const removeQuiz = () => confirm(`Delete ${title}?`, 'Delete', () => run(async () => {
    await api('DELETE', `/quizzes/${id}`)
    router.back()
  }))
  const removeQuestion = (question) => confirm('Delete this question?', 'Delete', () => run(async () => {
    await api('DELETE', `/quizzes/${id}/questions/${question.id}`)
    await quiz.reload()
  }))
  const decide = (question, approve) => run(async () => {
    await api('PUT', `/quizzes/${id}/questions/${question.id}/decision`, { data: { approve } })
    await quiz.reload()
  })
  const closeForm = () => {
    setEditing(null)
    return quiz.reload()
  }

  return (
    <Screen title={title} waitFor={quiz}>
      <Hint>{plural(approved.length, draft ? 'approved question' : 'question')} · {plural(marks, 'mark')} · {minutes} minutes</Hint>
      <ErrorText>{error}</ErrorText>
      {draft && (
        <Buttons>
          <Button title="Publish" onPress={publish} disabled={busy || undecided > 0 || approved.length === 0} />
          <Button quiet title="Delete" onPress={removeQuiz} disabled={busy} />
        </Buttons>
      )}
      {undecided > 0 && <Hint>Approve or reject every question before publishing. {undecided} left.</Hint>}
      {status === 'published' && <Buttons><Button title="Close exam and release results" onPress={close} disabled={busy} /></Buttons>}
      {status === 'closed' && <Hint>This exam is closed. Students can see their results.</Hint>}
      {!draft && status && <Buttons><Button quiet title="Mark answers" onPress={() => router.push(`/marks/${id}`)} /></Buttons>}

      {questions.map((q, i) => (editing === q.id
        ? <QuestionForm key={q.id} quizId={id} subjectId={subjectId} question={q} onClose={closeForm} />
        : (
          <View key={q.id} style={styles.question}>
            <Heading>{i + 1}. {q.question}</Heading>
            {q.options?.map((option, j) => {
              const correct = option === q.answer
              return (
                <View key={option} style={[styles.option, correct && styles.correct]} accessible accessibilityLabel={`${LETTERS[j]}. ${option}${correct ? ', correct answer' : ''}`}>
                  <View style={[styles.letter, correct && styles.letterCorrect]}>
                    <Text style={[styles.letterText, correct && styles.letterTextCorrect]}>{LETTERS[j]}</Text>
                  </View>
                  <Text style={styles.optionText}>{option}</Text>
                  {correct && <Ionicons name="checkmark-circle" size={20} color={colors.good} />}
                </View>
              )
            })}
            {!q.options && <Body>Answer key: {q.answer}</Body>}
            <Hint>{plural(q.marks, 'mark')}{draft && ` · ${STATE[q.approved]}`}</Hint>
            {draft && (
              <Buttons>
                {!q.approved && <Button title="Approve" onPress={() => decide(q, true)} disabled={busy} />}
                {q.approved !== false && <Button quiet title="Reject" onPress={() => decide(q, false)} disabled={busy} />}
                <Button quiet title="Edit" onPress={() => setEditing(q.id)} />
                <Button quiet title="Delete" onPress={() => removeQuestion(q)} />
              </Buttons>
            )}
          </View>
        )))}
      {draft && editing === 'new' && <QuestionForm quizId={id} subjectId={subjectId} onClose={closeForm} />}
      {draft && editing === null && <Buttons><Button quiet title="Add a question" onPress={() => setEditing('new')} /></Buttons>}
    </Screen>
  )
}

function QuestionForm({ quizId, subjectId, question, onClose }) {
  const topics = useLoad(`/subjects/${subjectId}/topics`).data ?? []
  const [text, setText] = useState(question?.question ?? '')
  const [isMcq, setIsMcq] = useState(question ? question.options !== null : true)
  const [options, setOptions] = useState(question?.options ?? ['', '', '', ''])
  const [correct, setCorrect] = useState(question?.options ? question.options.indexOf(question.answer) : null)
  const [model, setModel] = useState(question && !question.options ? question.answer : '')
  const [marks, setMarks] = useState(String(question?.marks ?? 1))
  const [topicId, setTopicId] = useState(question?.topic_id ?? null)
  const { run, busy, error } = useAction()

  const save = () => run(async () => {
    const filled = options.map((o) => o.trim()).filter(Boolean)
    const data = {
      question: text,
      options: isMcq ? filled : null,
      answer: isMcq ? options[correct]?.trim() : model,
      marks: Number(marks),
      topic_id: topicId,
    }
    if (!data.answer) throw new Error(isMcq ? 'Choose the correct option.' : 'Write the answer key.')
    const path = `/quizzes/${quizId}/questions`
    await (question ? api('PUT', `${path}/${question.id}`, { data }) : api('POST', path, { data }))
    await onClose()
  })

  return (
    <View style={styles.question}>
      <Choices
        label="Type"
        options={[{ value: true, label: 'Multiple choice' }, { value: false, label: 'Short answer' }]}
        value={isMcq}
        onChange={setIsMcq}
      />
      <Field label="Question" multiline value={text} onChangeText={setText} />
      {isMcq && options.map((option, i) => (
        <Field
          key={i}
          label={`Option ${LETTERS[i]}`}
          value={option}
          onChangeText={(value) => setOptions(options.map((o, j) => (j === i ? value : o)))}
        />
      ))}
      {isMcq
        ? <Choices label="Correct option" options={options.map((_, i) => ({ value: i, label: LETTERS[i] }))} value={correct} onChange={setCorrect} />
        : <Field label="Answer key (model answer used for marking)" multiline value={model} onChangeText={setModel} />}
      <Field label="Marks" value={marks} onChangeText={setMarks} keyboardType="number-pad" />
      {topics.length > 0 && (
        <Choices label="Topic" options={topics.map((t) => ({ value: t.id, label: t.name }))} value={topicId} onChange={setTopicId} />
      )}
      <ErrorText>{error}</ErrorText>
      <Buttons>
        <Button title="Save question" onPress={save} disabled={busy || text.trim().length < 3} />
        <Button quiet title="Cancel" onPress={onClose} disabled={busy} />
      </Buttons>
    </View>
  )
}

const styles = themed(() => ({
  question: {
    backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 16, paddingBottom: 8, marginTop: 14,
    boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 6, color: 'rgba(27,35,48,0.07)' }],
  },
  option: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, marginBottom: 8, backgroundColor: colors.panel,
  },
  correct: { backgroundColor: colors.goodSoft },
  letter: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card },
  letterCorrect: { backgroundColor: colors.good },
  letterText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  letterTextCorrect: { color: colors.onStatus },
  optionText: { flex: 1, color: colors.ink, fontSize: 15, lineHeight: 21 },
}))
