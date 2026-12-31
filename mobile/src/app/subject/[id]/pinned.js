import { useLocalSearchParams } from 'expo-router'
import Answer from '../../../Answer'
import { useLoad } from '../../../hooks'
import { Hint, Screen } from '../../../ui'

export default function Pinned() {
  const { id } = useLocalSearchParams()
  const pinned = useLoad(`/subjects/${id}/pinned`)
  return (
    <Screen title="Pinned answers" waitFor={pinned}>
      {pinned.data?.length === 0 && <Hint>Teachers can pin reviewed answers here for the whole class.</Hint>}
      {pinned.data?.map((item) => <Answer key={item.id} item={item} />)}
    </Screen>
  )
}
