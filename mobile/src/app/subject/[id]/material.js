import { useLocalSearchParams } from 'expo-router'
import Material from '../../../Material'
import { useLoad } from '../../../hooks'
import { Screen } from '../../../ui'

export default function SubjectMaterial() {
  const { id } = useLocalSearchParams()
  const subject = useLoad(`/subjects/${id}`)
  return (
    <Screen title="Study material" waitFor={subject}>
      {subject.data && <Material subject={subject.data} />}
    </Screen>
  )
}
