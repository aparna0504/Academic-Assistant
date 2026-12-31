// A subject's exams, and for students their own practice quizzes.
import { router } from 'expo-router'
import { useState } from 'react'
import Button from './Button'
import { api } from './api'
import { useAction, useLoad } from './hooks'
import { useSession } from './session'
import { Buttons, Choices, ErrorText, Field, Heading, Hint, Row, plural } from './ui'

const STATUS = { draft: 'Draft', published: 'Open', closed: 'Closed' }
const numbers = (...values) => values.map((value) => ({ value, label: String(value) }))

// "7 out of 10", or how much is marked so far while the AI marks short answers.
export function scoreText({ score, marked, total }) {
  if (!marked) return 'Not marked yet'
  return marked === total ? `${score} out of ${total}` : `${score} out of ${marked} so far`
}

export const averageOf = (results) => Math.round(results.reduce((sum, r) => sum + r.percent, 0) / results.length)

// Quizzes a student can take now, with the ones they have started first.
export const takeable = (quizzes) => quizzes
  .filter((q) => (q.attempt_id ? !q.submitted_at : q.status === 'published'))
  .sort((a, b) => Boolean(b.attempt_id) - Boolean(a.attempt_id))

// One line about a quiz. For students: whether they can take it, or their score.
export function quizDetail(quiz, student, withSubject = false) {
  const basics = [withSubject && quiz.subject, plural(quiz.questions, 'question'), `${quiz.minutes} minutes`].filter(Boolean).join(' · ')
  if (!student) return `${STATUS[quiz.status]} · ${basics}`
  if (!quiz.attempt_id) return quiz.status === 'closed' ? `${basics} · closed, you did not take it` : basics
  if (!quiz.submitted_at) return 'In progress. Tap to continue.'
  const when = new Date(quiz.submitted_at).toLocaleDateString()
  return [withSubject && quiz.subject, scoreText(quiz), when].filter(Boolean).join(' · ')
}

export const quizIcon = (quiz) => (quiz.submitted_at ? 'trophy-outline' : quiz.practice ? 'bulb-outline' : 'create-outline')

// Students read the instructions before the clock starts.
export function openQuiz(quiz, student) {
  if (!student) return router.push(`/quiz/${quiz.id}`)
  return router.push(quiz.attempt_id ? `/attempt/${quiz.attempt_id}` : `/start/${quiz.id}`)
}

export default function Quizzes({ subject }) {
  const { id, teaches } = subject
  const student = useSession().user.role === 'student'
  const quizzes = useLoad(`/subjects/${id}/quizzes`)
  const [making, setMaking] = useState(false)
  const exams = (quizzes.data ?? []).filter((q) => !q.practice)
  const practice = (quizzes.data ?? []).filter((q) => q.practice)

  const canOpen = (quiz) => (student ? quiz.attempt_id || quiz.status === 'published' : teaches)
  const row = (quiz) => (
    <Row
      key={quiz.id}
      icon={quizIcon(quiz)}
      title={quiz.title}
      detail={quizDetail(quiz, student)}
      onPress={canOpen(quiz) ? () => openQuiz(quiz, student) : undefined}
    />
  )

  return (
    <>
      {making && <NewQuiz subjectId={id} student={student} onClose={() => setMaking(false)} />}
      {!making && (student || teaches) && (
        <Buttons>
          <Button title={student ? 'Make a practice quiz' : 'Make an exam'} onPress={() => setMaking(true)} />
        </Buttons>
      )}
      <ErrorText>{quizzes.error}</ErrorText>
      <Heading>Exams</Heading>
      {quizzes.data && exams.length === 0 && <Hint>No exams yet.</Hint>}
      {exams.map(row)}
      {practice.length > 0 && <Heading>Your practice quizzes</Heading>}
      {practice.map(row)}
    </>
  )
}

function NewQuiz({ subjectId, student, onClose }) {
  const topics = useLoad(`/subjects/${subjectId}/topics`).data ?? []
  const notes = (useLoad(`/subjects/${subjectId}/documents`).data ?? []).filter((d) => d.kind === 'notes' && d.status === 'approved')
  const modules = [...new Set(notes.map((d) => d.module).filter(Boolean))].sort((a, b) => a - b)
  const [module, setModule] = useState(null)
  const [title, setTitle] = useState(student ? 'Practice quiz' : '')
  const [minutes, setMinutes] = useState(student ? 10 : 30)
  const [topicIds, setTopicIds] = useState([])
  const [mcq, setMcq] = useState(5)
  const [short, setShort] = useState(0)
  const [paperStyle, setPaperStyle] = useState(false)
  const { run, busy, error } = useAction()

  const create = (withAi) => run(async () => {
    const count = withAi ? { mcq, short } : {}
    const quiz = await api('POST', `/subjects/${subjectId}/quizzes`, {
      data: { title, minutes, module, topic_ids: topicIds, paper_style: paperStyle, ...count },
    })
    onClose()
    if (!student) return router.push(`/quiz/${quiz.id}`)
    const attempt = await api('POST', `/quizzes/${quiz.id}/start`)
    return router.push(`/attempt/${attempt.id}`)
  })

  return (
    <>
      <Field label="Title" value={title} onChangeText={setTitle} maxLength={120} />
      {modules.length > 0 && (
        <Choices
          label="Unit"
          options={[{ value: null, label: 'Whole subject' }, ...modules.map((m) => ({ value: m, label: `Module ${m}` }))]}
          value={module}
          onChange={setModule}
        />
      )}
      {topics.length > 0 && (
        <Choices
          label="Topics (optional)"
          options={topics.map((t) => ({ value: t.id, label: t.name }))}
          value={topicIds}
          onChange={setTopicIds}
        />
      )}
      <Choices label="Multiple-choice questions" options={numbers(0, 5, 10, 15, 20)} value={mcq} onChange={setMcq} />
      <Choices label="Short-answer questions" options={numbers(0, 2, 5, 10)} value={short} onChange={setShort} />
      <Choices label="Minutes" options={numbers(10, 20, 30, 60, 90, 180)} value={minutes} onChange={setMinutes} />
      <Choices
        label="Style"
        options={[{ value: false, label: 'Normal' }, { value: true, label: 'University question paper' }]}
        value={paperStyle}
        onChange={setPaperStyle}
      />
      <ErrorText>{error}</ErrorText>
      <Buttons>
        <Button
          title={busy ? 'Writing questions…' : student ? 'Make quiz and start' : 'Write questions with AI'}
          onPress={() => create(true)}
          disabled={busy || !title.trim() || mcq + short === 0}
        />
        {!student && <Button quiet title="Write them myself" onPress={() => create(false)} disabled={busy || !title.trim()} />}
        <Button quiet title="Cancel" onPress={onClose} disabled={busy} />
      </Buttons>
    </>
  )
}
