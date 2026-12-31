import { useState } from 'react'
import Button from '../../Button'
import ClassFields from '../../ClassFields'
import { api } from '../../api'
import { useAction, useLoad } from '../../hooks'
import { useSession } from '../../session'
import { Buttons, Choices, ErrorText, Field, Heading, Hint, Panel, Row, Screen, confirm } from '../../ui'

const ROLES = [
  { value: 'student', label: 'Student' },
  { value: 'faculty', label: 'Faculty' },
  { value: 'hod', label: 'HOD' },
  { value: 'admin', label: 'Administrator' },
]

const isCollegeEmail = (email, domain) => !domain || email.endsWith(`@${domain}`)

// Student management: new students' requests, adding students by hand, and every other account.
export default function People() {
  const { user: me } = useSession()
  const users = useLoad('/users')
  const domain = useLoad('/college').data?.domain
  const [role, setRole] = useState('student')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(null) // a user's id, 'student' or 'staff'
  const words = search.trim().toLowerCase()
  const waiting = (users.data ?? []).filter((u) => !u.approved)
  const shown = (users.data ?? []).filter((u) => u.approved && (words
    ? `${u.name} ${u.email} ${u.register_number ?? ''}`.toLowerCase().includes(words)
    : u.role === role))
  const done = () => {
    setOpen(null)
    return users.reload()
  }

  return (
    <Screen waitFor={users}>
      <Heading>New student requests</Heading>
      {waiting.length === 0 && <Hint>Students who register with their college email appear here for you to approve.</Hint>}
      {waiting.map((user) => <Request key={user.id} user={user} domain={domain} onDone={done} />)}

      <Heading>Add an account</Heading>
      {open === 'student' && <NewStudent domain={domain} onDone={done} />}
      {open === 'staff' && <NewStaff domain={domain} onDone={done} />}
      {open !== 'student' && open !== 'staff' && (
        <Buttons>
          <Button title="Add student" onPress={() => setOpen('student')} />
          <Button quiet title="Add faculty, HOD or administrator" onPress={() => setOpen('staff')} />
        </Buttons>
      )}

      <Heading>Everyone</Heading>
      <Field label="Search by name, email or register number" value={search} onChangeText={setSearch} autoCapitalize="none" />
      {!words && <Choices options={ROLES} value={role} onChange={setRole} />}
      {shown.map((user) => (
        <PersonRow
          key={user.id}
          user={user}
          isMe={user.id === me.id}
          open={open === user.id}
          onPress={() => setOpen(open === user.id ? null : user.id)}
          onDone={done}
        />
      ))}
    </Screen>
  )
}

// Approve only students who used the email address the college gave them.
function Request({ user, domain, onDone }) {
  const { run, busy, error } = useAction()
  const college = isCollegeEmail(user.email, domain)
  const answer = (send) => run(async () => {
    await send()
    await onDone()
  })
  const approve = () => answer(() => api('PATCH', `/users/${user.id}`, { data: { active: true } }))
  const reject = () => answer(() => api('DELETE', `/users/${user.id}`))
  const detail = [user.email, user.register_number && `Register number ${user.register_number}`, `${user.course}, semester ${user.semester}`]
  return (
    <>
      <Row title={user.name} detail={detail.filter(Boolean).join(' · ')}>
        {college && <Button title="Approve" onPress={approve} disabled={busy} />}
        <Button quiet title="Reject" onPress={() => confirm(`Reject ${user.name}?`, 'Reject', reject)} disabled={busy} />
      </Row>
      {!college && <ErrorText>Not a college email address (@{domain}), so it can only be rejected.</ErrorText>}
      <ErrorText>{error}</ErrorText>
    </>
  )
}

function PersonRow({ user, isMe, open, onPress, onDone }) {
  const [password, setPassword] = useState('')
  const { run, busy, error } = useAction()
  const change = (data) => run(async () => {
    await api('PATCH', `/users/${user.id}`, { data })
    setPassword('')
    await onDone()
  })
  const detail = [
    user.email, user.register_number, user.course, user.semester && `semester ${user.semester}`, !user.active && 'blocked',
  ]

  return (
    <>
      <Row title={user.name} detail={detail.filter(Boolean).join(' · ')} onPress={isMe ? undefined : onPress} />
      {open && (
        <Panel>
          <Field label="New password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
          <ErrorText>{error}</ErrorText>
          <Buttons>
            <Button title="Reset password" onPress={() => change({ password })} disabled={busy || password.length < 8} />
            {user.active
              ? <Button quiet title="Block" onPress={() => confirm(`Block ${user.name}? They won't be able to log in.`, 'Block', () => change({ active: false }))} />
              : <Button quiet title="Unblock" onPress={() => change({ active: true })} />}
          </Buttons>
        </Panel>
      )}
    </>
  )
}

const EmailField = ({ domain, value, onChange }) => (
  <Field
    label="College email"
    value={value}
    onChangeText={onChange}
    keyboardType="email-address"
    autoCapitalize="none"
    autoCorrect={false}
    placeholder={domain ? `name@${domain}` : undefined}
  />
)

// For a student who can't register themselves. They can log in at once with the first password.
function NewStudent({ domain, onDone }) {
  const courses = useLoad('/courses').data ?? []
  const [form, setForm] = useState({ name: '', email: '', register_number: '', password: '', course_id: null, semester: null })
  const set = (key) => (value) => setForm((old) => ({ ...old, [key]: value }))
  const { run, busy, error } = useAction()
  const save = () => run(async () => {
    await api('POST', '/users', { data: { ...form, role: 'student' } })
    await onDone()
  })
  const ready = form.name.trim() && form.email.trim() && form.register_number.trim() && form.password.length >= 8 && form.semester

  return (
    <>
      <Field label="Name" value={form.name} onChangeText={set('name')} />
      <EmailField domain={domain} value={form.email} onChange={set('email')} />
      <Field label="Register number" value={form.register_number} onChangeText={set('register_number')} autoCapitalize="characters" autoCorrect={false} />
      <ClassFields
        courses={courses}
        courseId={form.course_id}
        semester={form.semester}
        onCourse={(id) => setForm((old) => ({ ...old, course_id: id, semester: null }))}
        onSemester={set('semester')}
      />
      <Field label="First password (at least 8 characters)" value={form.password} onChangeText={set('password')} secureTextEntry autoComplete="new-password" />
      <Hint>Give the student this password. They can change it in Account.</Hint>
      <ErrorText>{error}</ErrorText>
      <Buttons>
        <Button title={busy ? 'Saving…' : 'Save student'} onPress={save} disabled={busy || !ready} />
        <Button quiet title="Cancel" onPress={onDone} />
      </Buttons>
    </>
  )
}

function NewStaff({ domain, onDone }) {
  const courses = useLoad('/courses').data ?? []
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'faculty', course_id: null })
  const set = (key) => (value) => setForm((old) => ({ ...old, [key]: value }))
  const { run, busy, error } = useAction()
  const save = () => run(async () => {
    await api('POST', '/users', { data: { ...form, course_id: form.role === 'hod' ? form.course_id : null } })
    await onDone()
  })

  return (
    <>
      <Choices label="Role" options={ROLES.filter((r) => r.value !== 'student')} value={form.role} onChange={set('role')} />
      <Field label="Name" value={form.name} onChangeText={set('name')} />
      <EmailField domain={domain} value={form.email} onChange={set('email')} />
      <Field label="First password (at least 8 characters)" value={form.password} onChangeText={set('password')} secureTextEntry autoComplete="new-password" />
      {form.role === 'hod' && (
        <Choices label="Course" options={courses.map((c) => ({ value: c.id, label: c.name }))} value={form.course_id} onChange={set('course_id')} />
      )}
      <ErrorText>{error}</ErrorText>
      <Buttons>
        <Button title="Add account" onPress={save} disabled={busy || !form.name || !form.email || form.password.length < 8} />
        <Button quiet title="Cancel" onPress={onDone} />
      </Buttons>
    </>
  )
}
