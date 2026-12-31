import { useState } from 'react'
import { Choices } from './ui'

// Staff can see subjects from several courses, so they look at one course at a time.
// Returns the subjects to show and the buttons that change the course (nothing when there is only one).
export function useCourse(subjects) {
  const [chosen, setChosen] = useState(null)
  const names = [...new Set(subjects.map((s) => s.course))]
  const course = names.includes(chosen) ? chosen : names[0]
  return {
    inCourse: subjects.filter((s) => s.course === course),
    buttons: names.length > 1
      ? <Choices label="Course" options={names.map((name) => ({ value: name, label: name }))} value={course} onChange={setChosen} />
      : null,
  }
}
