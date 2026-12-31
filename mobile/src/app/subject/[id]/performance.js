import { useLocalSearchParams } from 'expo-router'
import { useLoad } from '../../../hooks'
import { Bars, Heading, Hint, Screen, TopicBars, plural } from '../../../ui'

export default function Performance() {
  const { id } = useLocalSearchParams()
  const performance = useLoad(`/subjects/${id}/performance`)
  const { topics = [], exams = [], students = [] } = performance.data ?? {}
  const asked = topics.filter((t) => t.asked > 0).sort((a, b) => b.asked - a.asked)

  return (
    <Screen title="Class performance" waitFor={performance}>
      <Heading>Scores by topic, weakest first</Heading>
      {topics.length === 0 && <Hint>Add topics to this subject to see where the class is weak.</Hint>}
      <TopicBars topics={topics} />
      {asked.length > 0 && <Heading>Most-asked topics</Heading>}
      <Bars
        max={asked[0]?.asked}
        rows={asked.map((t) => ({ key: t.id, label: t.name, value: t.asked, text: plural(t.asked, 'question') }))}
      />
      <Heading>Exam averages</Heading>
      {exams.length === 0 && <Hint>No marked exams yet.</Hint>}
      <Bars rows={exams.map((e) => ({ key: e.id, label: e.title, value: e.percent, text: `${e.percent}% · ${plural(e.taken, 'student')}` }))} />
      {students.length > 0 && <Heading>Students, lowest average first</Heading>}
      <Bars rows={students.map((s) => ({ key: s.id, label: s.name, value: s.percent, text: `${s.percent}%` }))} />
    </Screen>
  )
}
