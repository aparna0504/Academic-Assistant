import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import Button from '../../../Button'
import ClassFields from '../../../ClassFields'
import { api } from '../../../api'
import { useAction, useLoad } from '../../../hooks'
import { Buttons, ErrorText, Field, Screen, confirm } from '../../../ui'

export default function EditSubject() {
  const { id } = useLocalSearchParams()
  const subject = useLoad(`/subjects/${id}`)
  return (
    <Screen title="Edit subject" waitFor={subject}>
      {subject.data && <SubjectForm subject={subject.data} />}
    </Screen>
  )
}

function SubjectForm({ subject }) {
  const courses = useLoad('/courses').data ?? []
  const [name, setName] = useState(subject.name)
  const [courseId, setCourseId] = useState(subject.course_id)
  const [semester, setSemester] = useState(subject.semester)
  const { run, busy, error } = useAction()

  const save = () => run(async () => {
    await api('PUT', `/subjects/${subject.id}`, { data: { name, course_id: courseId, semester } })
    router.back()
  })
  const remove = () => confirm(`Delete ${subject.name}?`, 'Delete', () => run(async () => {
    await api('DELETE', `/subjects/${subject.id}`)
    router.dismissTo('/')
  }))

  return (
    <>
      <Field label="Name of the subject" value={name} onChangeText={setName} />
      <ClassFields courses={courses} courseId={courseId} semester={semester} onCourse={setCourseId} onSemester={setSemester} />
      <ErrorText>{error}</ErrorText>
      <Buttons>
        <Button title="Save subject" onPress={save} disabled={busy || !name.trim()} />
        <Button quiet title="Delete subject" onPress={remove} disabled={busy} />
      </Buttons>
    </>
  )
}
