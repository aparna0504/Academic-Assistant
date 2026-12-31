import { useLoad } from '../../hooks'
import { DayBars, Heading, Hint, Row, Screen, plural } from '../../ui'

export default function Department() {
  const department = useLoad('/department')
  const { subjects = [], faculty = [], days = [] } = department.data ?? {}

  return (
    <Screen waitFor={department}>
      <Heading>Subjects</Heading>
      {subjects.map((s) => (
        <Row
          key={s.id}
          title={s.name}
          detail={[
            `Semester ${s.semester}`,
            s.percent === null ? 'no exam scores yet' : `exam average ${s.percent}%`,
            plural(s.questions, 'question'),
            s.pending > 0 && `${s.pending} waiting for approval`,
          ].filter(Boolean).join(' · ')}
          to={s.pending > 0 ? `/subject/${s.id}/material` : `/subject/${s.id}/performance`}
        />
      ))}
      <Heading>Faculty activity</Heading>
      {faculty.length === 0 && <Hint>No faculty have been given a subject yet.</Hint>}
      {faculty.map((f) => (
        <Row
          key={f.id}
          title={f.name}
          detail={`${plural(f.uploads, 'upload')} · ${f.quizzes} ${f.quizzes === 1 ? 'quiz' : 'quizzes'} · ${plural(f.reviews, 'answer')} reviewed`}
        />
      ))}
      <Heading>Questions asked, last 7 days</Heading>
      <DayBars days={days} />
    </Screen>
  )
}
