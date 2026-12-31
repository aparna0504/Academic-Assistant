// The university's scheme for every course: what is taught in each semester, with codes and credits.
import { useState } from 'react'
import { Linking } from 'react-native'
import { useLoad } from '../../hooks'
import { useSession } from '../../session'
import { Choices, Heading, Hint, Row, Screen, plural } from '../../ui'

export default function Syllabus() {
  const { user } = useSession()
  const syllabus = useLoad('/syllabus')
  const own = useLoad('/courses').data?.find((c) => c.id === user.course_id)?.name.toLowerCase()
  const [chosen, setChosen] = useState(null)
  const [semester, setSemester] = useState(user.semester ?? 1)

  const schemes = syllabus.data ?? []
  // Until they choose, people see their own course and semester.
  const scheme = schemes.find((s) => s.course === chosen) ?? schemes.find((s) => s.course.toLowerCase() === own) ?? schemes[0]
  const number = Math.min(semester, scheme?.semesters.length ?? 1)
  const entries = scheme?.semesters[number - 1] ?? []
  const groups = [...new Set(entries.map((e) => e.group))]

  return (
    <Screen waitFor={syllabus} onRefresh={syllabus.reload}>
      <Choices label="Course" options={schemes.map((s) => ({ value: s.course, label: s.course }))} value={scheme?.course} onChange={setChosen} />
      {scheme && (
        <>
          <Choices
            label="Semester"
            options={scheme.semesters.map((_, i) => ({ value: i + 1, label: String(i + 1) }))}
            value={number}
            onChange={setSemester}
          />
          <Heading>{`${scheme.course}, semester ${number}`}</Heading>
          <Hint>{`${scheme.scheme}. ${scheme.university}.`}</Hint>
          {groups.map((group) => (
            <Entries key={group ?? 'all'} group={group} entries={entries.filter((e) => e.group === group)} />
          ))}
          <Heading>Official syllabus</Heading>
          <Hint>{`Each subject's modules and books are in the official files. ${scheme.note}`}</Hint>
          {scheme.links.map(([title, url]) => (
            <Row key={url} icon="document-text-outline" title={title} detail={url.split('/')[2]} onPress={() => Linking.openURL(url).catch(() => {})} />
          ))}
        </>
      )}
    </Screen>
  )
}

// Subjects this person can open lead to the subject's page.
const Entries = ({ group, entries }) => (
  <>
    {group && <Heading>{group}</Heading>}
    {entries.map((e) => (
      <Row
        key={e.name}
        title={e.name}
        detail={[e.code, e.kind, e.credits && (e.credits.includes(' ') ? `${e.credits} credits` : plural(Number(e.credits), 'credit'))].filter(Boolean).join(' · ')}
        to={e.subject_id ? `/subject/${e.subject_id}` : undefined}
      />
    ))}
  </>
)
