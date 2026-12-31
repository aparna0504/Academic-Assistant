import { useState } from 'react'
import Button from '../Button'
import { api } from '../api'
import { useAction, useLoad } from '../hooks'
import { Buttons, ErrorText, Field, Hint, Panel, Row, Screen, confirm, plural } from '../ui'

export default function Courses() {
  const courses = useLoad('/courses')
  const [open, setOpen] = useState(null) // a course's id, or 'new'
  const done = () => {
    setOpen(null)
    return courses.reload()
  }

  return (
    <Screen title="Courses and semesters" waitFor={courses}>
      {open === 'new'
        ? <CourseForm onDone={done} />
        : <Buttons><Button title="Add a course" onPress={() => setOpen('new')} /></Buttons>}
      {courses.data?.length === 0 && <Hint>No courses yet.</Hint>}
      {courses.data?.map((course) => (open === course.id
        ? <CourseForm key={course.id} course={course} onDone={done} />
        : <Row key={course.id} title={course.name} detail={plural(course.semesters, 'semester')} onPress={() => setOpen(course.id)} />
      ))}
    </Screen>
  )
}

function CourseForm({ course, onDone }) {
  const [name, setName] = useState(course?.name ?? '')
  const [semesters, setSemesters] = useState(String(course?.semesters ?? 4))
  const { run, busy, error } = useAction()

  const save = () => run(async () => {
    const data = { name, semesters: Number(semesters) }
    await (course ? api('PUT', `/courses/${course.id}`, { data }) : api('POST', '/courses', { data }))
    await onDone()
  })
  const remove = () => confirm(`Delete ${course.name}?`, 'Delete', () => run(async () => {
    await api('DELETE', `/courses/${course.id}`)
    await onDone()
  }))

  return (
    <Panel>
      <Field label="Name of the course" value={name} onChangeText={setName} />
      <Field label="Number of semesters (1 to 12)" value={semesters} onChangeText={setSemesters} keyboardType="number-pad" />
      <ErrorText>{error}</ErrorText>
      <Buttons>
        <Button title="Save course" onPress={save} disabled={busy || !name.trim()} />
        {course && <Button quiet title="Delete" onPress={remove} disabled={busy} />}
        <Button quiet title="Cancel" onPress={onDone} />
      </Buttons>
    </Panel>
  )
}
