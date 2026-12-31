import { useLocalSearchParams } from 'expo-router'
import Quizzes from '../../../Quizzes'
import { useLoad } from '../../../hooks'
import { Screen } from '../../../ui'

export default function SubjectQuizzes() {
  const { id } = useLocalSearchParams()
  const subject = useLoad(`/subjects/${id}`)
  return (
    <Screen title="Quizzes and exams" waitFor={subject}>
      {subject.data && <Quizzes subject={subject.data} />}
    </Screen>
  )
}
