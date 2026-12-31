import { useLocalSearchParams } from 'expo-router'
import { Fragment, useState } from 'react'
import Answer from '../../../Answer'
import { useLoad } from '../../../hooks'
import { Hint, Panel, Row, Screen } from '../../../ui'

// The answers a student rated, and whether a teacher has answered since.
export default function Feedback() {
  const { id } = useLocalSearchParams()
  const feedback = useLoad(`/subjects/${id}/feedback`)
  const [open, setOpen] = useState(null)

  const detail = (item) => [
    item.helpful ? 'Helpful' : 'Not helpful',
    item.rated_at && new Date(item.rated_at).toLocaleDateString(),
    item.correction && 'answered by your teacher',
  ].filter(Boolean).join(' · ')

  return (
    <Screen title="Your feedback" waitFor={feedback}>
      {feedback.data?.length === 0 && <Hint>Answers you mark helpful or not helpful appear here.</Hint>}
      {feedback.data?.map((item) => (
        <Fragment key={item.id}>
          <Row title={item.question} detail={detail(item)} onPress={() => setOpen(open === item.id ? null : item.id)} />
          {open === item.id && <Panel><Answer item={item} chat /></Panel>}
        </Fragment>
      ))}
    </Screen>
  )
}
