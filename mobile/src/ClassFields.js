import { Choices } from './ui'

// Picks a course, then one of its semesters.
export default function ClassFields({ courses, courseId, semester, onCourse, onSemester }) {
  const course = courses.find((c) => c.id === courseId)
  const semesters = Array.from({ length: course?.semesters ?? 0 }, (_, i) => ({ value: i + 1, label: String(i + 1) }))
  return (
    <>
      <Choices label="Course" options={courses.map((c) => ({ value: c.id, label: c.name }))} value={courseId} onChange={onCourse} />
      {course && <Choices label="Semester" options={semesters} value={semester} onChange={onSemester} />}
    </>
  )
}
