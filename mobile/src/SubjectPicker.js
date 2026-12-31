import { useState } from 'react'
import { useLoad } from './hooks'
import { Choices, Hint, Screen } from './ui'

const className = (subject) => `${subject.course}, semester ${subject.semester}`

// Choose a class, then a subject. `children` gets the subject.
export default function SubjectPicker({ children }) {
  const subjects = useLoad('/subjects')
  const [chosenClass, setChosenClass] = useState(null)
  const [subjectId, setSubjectId] = useState(null)
  const all = subjects.data ?? []
  const classes = [...new Set(all.map(className))]
  const current = chosenClass ?? (classes.length === 1 ? classes[0] : null)
  const inClass = all.filter((s) => className(s) === current)
  const subject = inClass.find((s) => s.id === subjectId)

  return (
    <Screen waitFor={subjects}>
      {all.length === 0 && <Hint>You have no subjects yet. The administrator can add them.</Hint>}
      {classes.length > 0 && (
        <Choices label="Course and semester" options={classes.map((c) => ({ value: c, label: c }))} value={current} onChange={setChosenClass} />
      )}
      {current && (
        <Choices label="Subject" options={inClass.map((s) => ({ value: s.id, label: s.name }))} value={subjectId} onChange={setSubjectId} />
      )}
      {subject && children(subject)}
    </Screen>
  )
}
