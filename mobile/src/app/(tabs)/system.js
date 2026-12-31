import { useState } from 'react'
import Button from '../../Button'
import { api } from '../../api'
import { useAction, useLoad } from '../../hooks'
import { Choices, DayBars, ErrorText, Field, Heading, Hint, Row, Screen, Stats } from '../../ui'

const TOTALS = {
  students: ['Students', 'school-outline'],
  teachers: ['Faculty and HODs', 'easel-outline'],
  documents: ['Documents', 'document-text-outline'],
  questions: ['Questions asked', 'chatbubbles-outline'],
  quizzes_taken: ['Quizzes and exams taken', 'checkbox-outline'],
}

export default function System() {
  const reports = useLoad('/reports')
  const settings = useLoad('/settings')
  const { totals = {}, days = [], log = [] } = reports.data ?? {}

  return (
    <Screen waitFor={reports}>
      <Heading>Settings</Heading>
      {settings.data && <Settings saved={settings.data} />}
      <Heading>Usage</Heading>
      <Stats items={Object.entries(TOTALS).map(([key, [label, icon]]) => ({ label, icon, value: totals[key] ?? 0 }))} />
      <Heading>Questions asked, last 7 days</Heading>
      <DayBars days={days} />
      <Heading>Audit log</Heading>
      {log.length === 0 && <Hint>Changes people make will be listed here.</Hint>}
      {log.map((entry) => (
        <Row key={entry.id} title={entry.action} detail={`${entry.name ?? 'Deleted account'} · ${new Date(entry.created_at).toLocaleString()}`} />
      ))}
    </Screen>
  )
}

function Settings({ saved }) {
  const [approval, setApproval] = useState(saved.hod_approves_notes)
  const [limit, setLimit] = useState(String(saved.daily_question_limit))
  const [domain, setDomain] = useState(saved.college_domain ?? '')
  const [done, setDone] = useState(false)
  const { run, busy, error } = useAction()
  const save = () => run(async () => {
    setDone(false)
    const data = { hod_approves_notes: approval, daily_question_limit: Number(limit), college_domain: domain.trim() || null }
    await api('PUT', '/settings', { data })
    setDone(true)
  })
  return (
    <>
      <Choices
        label="New study material"
        options={[{ value: true, label: 'HOD approves it first' }, { value: false, label: 'Published at once' }]}
        value={approval}
        onChange={setApproval}
      />
      <Field label="AI requests per student each day" value={limit} onChangeText={setLimit} keyboardType="number-pad" />
      <Field label="College email domain" value={domain} onChangeText={setDomain} autoCapitalize="none" autoCorrect={false} placeholder="college.edu" />
      <Hint>Only email addresses ending in @{domain.trim() || '…'} can register, log in or be added.</Hint>
      <ErrorText>{error}</ErrorText>
      <Button title="Save settings" onPress={save} disabled={busy} />
      {done && <Hint>Saved.</Hint>}
    </>
  )
}
