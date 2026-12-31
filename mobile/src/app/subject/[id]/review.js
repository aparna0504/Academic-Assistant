import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import Answer from '../../../Answer'
import Button from '../../../Button'
import { api } from '../../../api'
import { useAction, useLoad } from '../../../hooks'
import { Buttons, Choices, ErrorText, Field, Hint, Panel, Row, Screen } from '../../../ui'

const SHOW = [
  { value: 'waiting', label: 'To review', empty: 'Nothing to review. Answers students mark as not helpful appear here.' },
  { value: 'rated', label: 'All feedback', empty: 'No feedback yet.' },
  { value: 'all', label: 'All questions', empty: 'Questions students ask the AI assistant appear here, without names.' },
]

export default function Review() {
  const { id } = useLocalSearchParams()
  const [show, setShow] = useState('waiting')
  const questions = useLoad(`/subjects/${id}/review?show=${show}`)
  const [open, setOpen] = useState(null)

  return (
    <Screen title="Review answers">
      <Choices options={SHOW} value={show} onChange={setShow} />
      <ErrorText>{questions.error}</ErrorText>
      {questions.data?.length === 0 && <Hint>{SHOW.find((s) => s.value === show).empty}</Hint>}
      {questions.data?.map((item) => (
        <Item
          key={item.id}
          item={item}
          open={open === item.id}
          onPress={() => setOpen(open === item.id ? null : item.id)}
          onSaved={questions.reload}
        />
      ))}
    </Screen>
  )
}

function Item({ item, open, onPress, onSaved }) {
  const [correction, setCorrection] = useState(item.correction ?? '')
  const { run, busy, error } = useAction()
  const save = (pinned) => run(async () => {
    await api('PUT', `/questions/${item.id}/correction`, { data: { correction, pinned } })
    await onSaved()
  })
  const state = [
    item.helpful === false && 'Marked not helpful',
    item.helpful && 'Marked helpful',
    item.correction && 'answered by you',
    item.pinned && 'pinned',
  ].filter(Boolean).join(' · ')

  return (
    <>
      <Row title={item.question} detail={state} onPress={onPress} />
      {open && (
        <Panel>
          {item.comment && <Hint>Student's comment: {item.comment}</Hint>}
          <Answer item={item} />
          <Field label="Your answer (the student is told)" multiline value={correction} onChangeText={setCorrection} />
          <ErrorText>{error}</ErrorText>
          <Buttons>
            <Button title={correction.trim() ? 'Save' : 'No correction needed'} onPress={() => save(item.pinned)} disabled={busy} />
            <Button quiet title={item.pinned ? 'Unpin' : 'Save and pin for the class'} onPress={() => save(!item.pinned)} disabled={busy} />
          </Buttons>
        </Panel>
      )}
    </>
  )
}
