import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import Button from '../../Button'
import ClassCard from '../../ClassCard'
import ClassFields from '../../ClassFields'
import Logo from '../../Logo'
import { useCourse } from '../../CoursePicker'
import { averageOf, openQuiz, takeable } from '../../Quizzes'
import { alertKind } from '../../alertKind'
import { api } from '../../api'
import { useAction, useLoad } from '../../hooks'
import { useSession } from '../../session'
import { colors, themed } from '../../theme'
import { Buttons, ErrorText, Field, Heading, Hint, Row, Screen, plural } from '../../ui'

const TASK_ICONS = {
  review: 'chatbox-ellipses-outline',
  exam: 'create-outline',
  material: 'document-text-outline',
  student: 'person-add-outline',
}

// What needs doing now, then the person's subjects.
export default function Home() {
  const { user } = useSession()
  const student = user.role === 'student'
  const subjects = useLoad('/subjects')
  const progress = useLoad(student ? '/me/progress' : null)
  const today = useLoad('/me/today')
  const quizzes = useLoad(student ? '/me/quizzes' : null)
  const alerts = useLoad('/notifications')
  const [search, setSearch] = useState('')
  const reload = () => Promise.all([subjects, progress, today, quizzes, alerts].map((l) => l.reload()))

  const list = subjects.data ?? []
  const { inCourse, buttons } = useCourse(list)
  // A search looks in every course.
  const searching = search.trim() !== ''
  const shown = searching ? list.filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase())) : inCourse
  const empty = {
    student: 'No subjects have been added for this semester yet.',
    admin: 'Add a course first, then its subjects.',
  }[user.role] ?? 'You have no subjects yet. The administrator can add them.'

  // The student's own marks for each subject, or null when they have none yet.
  const marks = (id) => {
    if (!student || !progress.data) return undefined
    const subject = progress.data.subjects.find((s) => s.id === id)
    return subject ? { ...subject, weak: subject.topics.filter((t) => t.weak).length } : null
  }

  const found = searching && shown.length === 0
    ? <Hint>No subject matches "{search.trim()}".</Hint>
    : (
      <View style={styles.grid}>
        {shown.map((subject) => (
          <ClassCard
            key={subject.id}
            id={subject.id}
            name={subject.name}
            detail={`${subject.course}, semester ${subject.semester}`}
            progress={marks(subject.id)}
          />
        ))}
      </View>
    )

  return (
    <Screen waitFor={subjects} onRefresh={reload}>
      <Search value={search} onChange={setSearch} />
      {searching ? found : (
        <>
          <Card quizzes={student ? takeable(quizzes.data ?? []) : []} task={today.data?.tasks[0]} role={user.role} />
          <Shortcuts role={user.role} />
          {student && progress.data && <Marks progress={progress.data} />}
          <ToDo today={today.data} alerts={alerts.data ?? []} student={student} />

          <Heading>{student ? 'Your subjects' : 'Subjects'}</Heading>
          {student && <ClassSwitch onChange={reload} />}
          {user.role === 'admin' && <Add onChange={subjects.reload} />}
          {list.length === 0 && <Hint>{empty}</Hint>}
          {buttons}
          {found}
        </>
      )}
    </Screen>
  )
}

const ASK = { label: 'AI assistant', title: 'Stuck on something?', detail: 'Get answers from your own notes, with the page.', button: 'Ask now', to: '/pick?page=ask' }
// What the green card offers when no exam and no job is waiting.
const OFFERS = {
  student: ASK,
  faculty: { label: 'All caught up', title: 'Make a new exam', detail: 'AI writes the questions. You approve each one.', button: 'Open quizzes', to: '/quizzes' },
  hod: { label: 'All caught up', title: 'See your department', detail: 'Exam averages and activity for every subject.', button: 'Open reports', to: '/department' },
  admin: { label: 'All caught up', title: 'Manage your college', detail: 'Add people, subjects and courses.', button: 'Open people', to: '/people' },
}

// The green card at the top: the exam to take, the first job waiting, or something useful to do.
// An exam already started comes first, because its clock is running.
function Card({ quizzes: [quiz, ...others], task, role }) {
  let card = OFFERS[role] ?? ASK
  if (quiz) {
    const started = Boolean(quiz.attempt_id)
    card = {
      label: started ? 'In progress' : quiz.practice ? 'Practice quiz' : 'Exam to take',
      title: quiz.title,
      detail: `${quiz.subject} · ${quiz.minutes} minutes · ${plural(quiz.total, 'mark')}`,
      button: started ? 'Continue' : 'Start',
      open: () => openQuiz(quiz, true),
    }
  } else if (task) {
    card = { label: 'To do', title: task.title, detail: task.detail, button: 'Open', to: task.link }
  }
  return (
    <View style={styles.hero}>
      <View style={styles.heroCircle} />
      <View style={styles.heroArt}><Logo height={112} color="#f3e3bd" /></View>
      <View style={styles.heroText}>
        <Text style={styles.heroLabel}>{card.label}</Text>
        <Text accessibilityRole="header" style={styles.heroTitle}>{card.title}</Text>
        {card.detail ? <Text style={styles.heroDetail}>{card.detail}</Text> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${card.button}: ${card.title}`}
          onPress={card.open ?? (() => router.navigate(card.to))}
          style={({ pressed }) => [styles.heroButton, pressed && styles.pressed]}
        >
          <Text style={styles.heroButtonText}>{card.button}</Text>
          <Ionicons name="arrow-forward" size={16} color="#0b3d2a" />
        </Pressable>
        {others.length > 0 && (
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.navigate('/quizzes')}>
            <Text style={styles.heroMore}>{others.length} more to take</Text>
          </Pressable>
        )}
      </View>
    </View>
  )
}

const PERFORMANCE = ['stats-chart', 'Class marks', '/pick?page=performance']
const SHORTCUTS = {
  student: [['sparkles', 'Ask AI', '/pick?page=ask'], ['book', 'Notes', '/pick?page=material'], ['create', 'Quizzes', '/quizzes'], ['trophy', 'Progress', '/progress']],
  faculty: [['cloud-upload', 'Files', '/documents'], ['create', 'Exams', '/quizzes'], ['chatbox-ellipses', 'Review', '/pick?page=review'], PERFORMANCE],
  hod: [['document-text', 'Files', '/documents'], ['create', 'Exams', '/quizzes'], ['bar-chart', 'Reports', '/department'], PERFORMANCE],
  admin: [['people', 'People', '/people'], ['library', 'Courses', '/courses'], ['settings', 'System', '/system'], PERFORMANCE],
}

const Shortcuts = ({ role }) => (
  <View style={styles.shortcuts}>
    {(SHORTCUTS[role] ?? []).map(([icon, label, to]) => (
      <Pressable
        key={label}
        accessibilityRole="link"
        onPress={() => router.navigate(to)}
        style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}
      >
        <View style={styles.shortcutIcon}><Ionicons name={icon} size={26} color={colors.accent} /></View>
        <Text style={styles.shortcutText} numberOfLines={1}>{label}</Text>
      </Pressable>
    ))}
  </View>
)

function Marks({ progress: { results, subjects } }) {
  const weak = subjects.flatMap((s) => s.topics).filter((t) => t.weak).length
  if (results.length === 0) return null
  return (
    <View style={styles.marks}>
      <Mark label="Average" value={`${averageOf(results)}%`} />
      <Mark label="To revise" value={plural(weak, 'topic')} />
    </View>
  )
}

const Mark = ({ label, value }) => (
  <Pressable
    accessibilityRole="link"
    accessibilityLabel={`${label}: ${value}. Open your progress`}
    onPress={() => router.navigate('/progress')}
    style={({ pressed }) => [styles.mark, pressed && styles.pressed]}
  >
    <Text style={styles.markLabel}>{label}</Text>
    <Text style={styles.markValue}>{value}</Text>
  </Pressable>
)

function openAlert({ id, link }) {
  api('POST', `/notifications/${id}/read`).catch(() => {})
  router.push(link ?? '/alerts')
}

// Jobs waiting for this person, their last chat and their newest unread alerts.
function ToDo({ today, alerts, student }) {
  if (!today) return null
  const { chat } = today
  const tasks = student ? [] : today.tasks.slice(1) // the first is on the green card
  const unread = alerts.filter((a) => !a.read)
  const news = unread.slice(0, 3)
  return (
    <>
      {tasks.length > 0 && <Heading>Also to do</Heading>}
      {tasks.map((t) => <Row key={t.link + t.title} icon={TASK_ICONS[t.kind]} title={t.title} detail={t.detail} to={t.link} />)}
      {news.length > 0 && <Heading>New</Heading>}
      {news.map((a) => (
        <Row key={a.id} icon={alertKind(a.message).icon} title={a.message} onPress={() => openAlert(a)} />
      ))}
      {unread.length > news.length && <Buttons><Button quiet title={`See all ${unread.length} alerts`} onPress={() => router.push('/alerts')} /></Buttons>}
      {chat && <Heading>Carry on</Heading>}
      {chat && (
        <Row icon="chatbubbles-outline" title={chat.title} detail={`Your last chat · ${chat.subject}`} to={`/subject/${chat.subject_id}/ask?chat=${chat.id}`} />
      )}
    </>
  )
}

function Search({ value, onChange }) {
  return (
    <View style={styles.search}>
      <Ionicons name="search" size={20} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="Search subjects"
        placeholderTextColor={colors.muted}
        accessibilityLabel="Search subjects"
        autoCorrect={false}
        style={styles.searchInput}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => onChange('')}>
          <Ionicons name="close-circle" size={20} color={colors.muted} />
        </Pressable>
      ) : null}
    </View>
  )
}

// Semesters of the student's course as pills. A course row appears only when there is more than one course.
function ClassSwitch({ onChange }) {
  const { user, refresh } = useSession()
  const courses = useLoad('/courses').data ?? []
  const [courseId, setCourseId] = useState(user.course_id)
  const { run, busy, error } = useAction()
  const course = courses.find((c) => c.id === courseId)
  const ownFirst = [...courses].sort((a, b) => (b.id === user.course_id) - (a.id === user.course_id))
  const chosen = courseId === user.course_id ? user.semester : null

  const choose = (semester) => run(async () => {
    await api('PUT', '/me/class', { data: { course_id: courseId, semester } })
    await Promise.all([refresh(), onChange()])
  })

  return (
    <View style={styles.switch}>
      {courses.length > 1 && (
        <Pills
          label="Course"
          options={ownFirst.map((c) => ({ value: c.id, label: c.name }))}
          value={courseId}
          onChange={setCourseId}
        />
      )}
      {course && (
        <Pills
          label="Semester"
          options={Array.from({ length: course.semesters }, (_, i) => ({ value: i + 1, label: `Sem ${i + 1}` }))}
          value={chosen}
          onChange={(semester) => semester !== chosen && choose(semester)}
          disabled={busy}
        />
      )}
      <ErrorText>{error}</ErrorText>
    </View>
  )
}

function Pills({ label, options, value, onChange, disabled }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      contentContainerStyle={styles.pills}
    >
      {options.map((option) => {
        const on = option.value === value
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, disabled }}
            accessibilityLabel={`${label} ${option.label}`}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [styles.pill, on && styles.pillOn, pressed && !on && styles.pillPressed]}
          >
            <Text style={[styles.pillText, on && styles.pillTextOn]}>{option.label}</Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

function Add({ onChange }) {
  const courses = useLoad('/courses').data ?? []
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [courseId, setCourseId] = useState(null)
  const [semester, setSemester] = useState(null)
  const { run, busy, error } = useAction()

  const save = () => run(async () => {
    await api('POST', '/subjects', { data: { name, course_id: courseId, semester } })
    setName('')
    await onChange()
  })

  if (!adding) {
    return (
      <Buttons>
        {courses.length > 0 && <Button title="Add a subject" onPress={() => setAdding(true)} />}
        <Button quiet title="Courses and semesters" onPress={() => router.push('/courses')} />
      </Buttons>
    )
  }
  return (
    <>
      <ClassFields courses={courses} courseId={courseId} semester={semester} onCourse={setCourseId} onSemester={setSemester} />
      <Field label="Name of the subject" value={name} onChangeText={setName} />
      <ErrorText>{error}</ErrorText>
      <Buttons>
        <Button title="Add subject" onPress={save} disabled={busy || !name.trim() || !courseId || !semester} />
        <Button quiet title="Done" onPress={() => setAdding(false)} />
      </Buttons>
    </>
  )
}

const styles = themed(() => ({
  pressed: { opacity: 0.7 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 4 },
  hero: { backgroundColor: colors.hero, borderRadius: 20, overflow: 'hidden', minHeight: 176 },
  heroCircle: { position: 'absolute', right: -50, top: -20, width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(255,255,255,0.07)' },
  heroArt: { position: 'absolute', right: 18, top: 0, bottom: 0, justifyContent: 'center' },
  heroText: { padding: 18, paddingRight: 128, alignItems: 'flex-start' },
  heroLabel: { color: 'rgba(255,255,255,0.9)', fontSize: 14 },
  heroTitle: { color: '#fff', fontSize: 21, fontWeight: '700', lineHeight: 27, marginTop: 6 },
  heroDetail: { color: 'rgba(255,255,255,0.88)', fontSize: 14, lineHeight: 20, marginTop: 4 },
  heroButton: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 16, marginTop: 14, borderRadius: 12, backgroundColor: '#fff',
  },
  heroButtonText: { color: '#0b3d2a', fontSize: 14, fontWeight: '700' },
  heroMore: { color: '#fff', fontSize: 14, fontWeight: '600', textDecorationLine: 'underline', marginTop: 12 },
  shortcuts: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20, marginBottom: 20 },
  shortcut: { flex: 1, alignItems: 'center', gap: 8 },
  shortcutIcon: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.panel },
  shortcutText: { color: colors.ink, fontSize: 13, fontWeight: '500' },
  marks: { flexDirection: 'row', gap: 12 },
  mark: { flex: 1, padding: 14, borderRadius: 16, backgroundColor: colors.highlight },
  markLabel: { color: colors.muted, fontSize: 14 },
  markValue: { color: colors.ink, fontSize: 24, fontWeight: '700', marginTop: 2 },
  switch: { marginBottom: 6 },
  pills: { gap: 8, paddingBottom: 10 },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 16,
    borderRadius: 12, backgroundColor: colors.panel,
  },
  pillOn: { backgroundColor: colors.accent },
  pillPressed: { backgroundColor: colors.accentSoft },
  pillText: { color: colors.ink, fontSize: 15, fontWeight: '500' },
  pillTextOn: { color: colors.onAccent, fontWeight: '600' },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 16, marginBottom: 16,
    borderRadius: 14, backgroundColor: colors.panel,
  },
  searchInput: { flex: 1, fontSize: 16, color: colors.ink, paddingVertical: 10 },
}))
