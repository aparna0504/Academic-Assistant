import Quizzes, { openQuiz, quizDetail, quizIcon, takeable } from '../../Quizzes'
import SubjectPicker from '../../SubjectPicker'
import { useLoad } from '../../hooks'
import { useSession } from '../../session'
import { Heading, Hint, Row, Screen } from '../../ui'

export default function QuizzesTab() {
  const student = useSession().user.role === 'student'
  if (student) return <MyQuizzes />
  return <SubjectPicker>{(subject) => <Quizzes key={subject.id} subject={subject} />}</SubjectPicker>
}

// Every subject's quizzes in one place: what can be taken now, and past scores.
function MyQuizzes() {
  const quizzes = useLoad('/me/quizzes')
  const all = quizzes.data ?? []
  const available = takeable(all)
  const history = all.filter((q) => q.submitted_at).sort((a, b) => b.submitted_at.localeCompare(a.submitted_at))
  const row = (quiz) => (
    <Row key={quiz.id} icon={quizIcon(quiz)} title={quiz.title} detail={quizDetail(quiz, true, true)} onPress={() => openQuiz(quiz, true)} />
  )

  return (
    <Screen waitFor={quizzes}>
      <Heading>Available</Heading>
      {available.length === 0 && <Hint>No quizzes to take now. New exams also appear in Alerts.</Hint>}
      {available.map(row)}
      <Heading>Score history</Heading>
      {history.length === 0 && <Hint>Your scores appear here after you hand in a quiz.</Hint>}
      {history.map(row)}
      <Hint>To make a practice quiz, open a subject and choose Quizzes and exams.</Hint>
    </Screen>
  )
}
