import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import Button from '../../../Button'
import { api } from '../../../api'
import { useAction, useLoad } from '../../../hooks'
import { Choices, ErrorText, Hint, Screen } from '../../../ui'

export default function Teachers() {
  const { id } = useLocalSearchParams()
  const subject = useLoad(`/subjects/${id}`)
  const users = useLoad('/users')
  const [picked, setPicked] = useState(null)
  const { run, busy, error } = useAction()
  const staff = (users.data ?? []).filter((u) => u.active && ['faculty', 'hod'].includes(u.role))
  const chosen = picked ?? subject.data?.teachers.map((t) => t.id) ?? []

  const save = () => run(async () => {
    await api('PUT', `/subjects/${id}/teachers`, { data: { user_ids: chosen } })
    router.back()
  })

  return (
    <Screen title="Choose teachers" waitFor={subject.data ? users : subject}>
      {staff.length === 0 && <Hint>Add faculty accounts under People first.</Hint>}
      <Choices options={staff.map((u) => ({ value: u.id, label: u.name }))} value={chosen} onChange={setPicked} />
      <ErrorText>{error}</ErrorText>
      <Button title="Save" onPress={save} disabled={busy} />
    </Screen>
  )
}
