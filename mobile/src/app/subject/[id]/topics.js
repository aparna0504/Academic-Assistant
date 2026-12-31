import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import Button from '../../../Button'
import { api } from '../../../api'
import { useAction, useLoad } from '../../../hooks'
import { ErrorText, Field, Hint, Row, Screen, confirm } from '../../../ui'

export default function Topics() {
  const { id } = useLocalSearchParams()
  const path = `/subjects/${id}/topics`
  const topics = useLoad(path)
  const [name, setName] = useState('')
  const { run, busy, error } = useAction()

  const add = () => run(async () => {
    await api('POST', path, { data: { name } })
    setName('')
    await topics.reload()
  })
  const remove = (topic) => confirm(`Delete the topic ${topic.name}?`, 'Delete', () => run(async () => {
    await api('DELETE', `${path}/${topic.id}`)
    await topics.reload()
  }))

  return (
    <Screen title="Topics" waitFor={topics}>
      <Hint>Add the units of your syllabus. Quizzes and weak-topic reports use them.</Hint>
      <Field label="New topic" value={name} onChangeText={setName} onSubmitEditing={add} />
      <Button title="Add topic" onPress={add} disabled={busy || !name.trim()} />
      <ErrorText>{error}</ErrorText>
      {topics.data?.map((topic) => (
        <Row key={topic.id} title={topic.name}>
          <Button quiet title="Delete" onPress={() => remove(topic)} />
        </Row>
      ))}
    </Screen>
  )
}
