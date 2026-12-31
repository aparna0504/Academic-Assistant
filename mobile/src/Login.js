// What people see before they are logged in.
import { useEffect, useState } from 'react'
import Ionicons from '@expo/vector-icons/Ionicons'
import { StatusBar } from 'expo-status-bar'
import { BackHandler, Pressable, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import Button from './Button'
import ClassFields from './ClassFields'
import Logo from './Logo'
import { api } from './api'
import { useAction } from './hooks'
import { useSession } from './session'
import { colors, serif, themed } from './theme'
import { Buttons, ErrorText, Field, Hint, Screen } from './ui'

const FORMS = { login: LoginForm, register: RegisterForm, forgot: ForgotForm }
// The heading and the line under it on each form.
const TITLES = {
  login: ['Welcome back', 'Log in to your classes.'],
  register: ['Join your class', 'Register as a student with your college email.'],
  forgot: ['New password', 'The administrator will give you a new one.'],
}

export default function Login() {
  const [page, setPage] = useState('welcome')
  const [email, setEmail] = useState('') // kept when moving between the forms
  const [message, setMessage] = useState(null)
  const [domain, setDomain] = useState(null) // only the college's own email addresses work
  const Form = FORMS[page]

  useEffect(() => {
    api('GET', '/college').then((college) => setDomain(college.domain)).catch(() => {})
  }, [])

  function open(next, text = null) {
    setPage(next)
    setMessage(text)
  }

  // The phone's back button goes back a page instead of closing the app.
  const back = page === 'forgot' ? 'login' : 'welcome'
  useEffect(() => {
    if (page === 'welcome') return undefined
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      setPage(back)
      setMessage(null)
      return true
    })
    return () => listener.remove()
  }, [page, back])

  if (page === 'welcome') return <Welcome open={open} />
  return (
    <SafeAreaView style={styles.page}>
      <Screen key={page}>
        <View style={styles.top}>
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => open(back)} style={({ pressed }) => [styles.back, pressed && styles.faded]}>
            <Ionicons name="arrow-back" size={22} color={colors.ink} />
          </Pressable>
          <Logo height={46} />
        </View>
        <Text accessibilityRole="header" style={styles.title}>{TITLES[page][0]}</Text>
        <Text style={styles.line}>{TITLES[page][1]}</Text>
        {message && <Hint>{message}</Hint>}
        <Form
          open={open}
          emailField={(
            <>
              <Field label={domain ? 'College email' : 'Email'} value={email} onChangeText={setEmail} keyboardType="email-address"
                autoCapitalize="none" autoCorrect={false} autoComplete="email" placeholder={domain ? `name@${domain}` : undefined} />
              {domain && <Hint>Only email addresses the college gave you, ending in @{domain}, can be used.</Hint>}
            </>
          )}
          email={email.trim()}
        />
      </Screen>
    </SafeAreaView>
  )
}

// The first thing people see.
function Welcome({ open }) {
  return (
    <SafeAreaView style={styles.welcome}>
      <StatusBar style="light" />
      <View style={styles.glow} />
      <View style={styles.welcomeBody}>
        <Text style={styles.brandText}>Academic Assistant</Text>
        <Text accessibilityRole="header" style={styles.headline}>{'Good Notes\nBetter Marks'}</Text>
        <Text style={styles.tagline}>Answers from your own notes, practice quizzes and your progress in one place.</Text>
        <View style={styles.art}><Logo height={190} color="#f3e3bd" /></View>
        <Pressable accessibilityRole="button" onPress={() => open('register')} style={({ pressed }) => [styles.start, pressed && styles.faded]}>
          <Text style={styles.startText}>Get Started</Text>
          <Ionicons name="arrow-forward" size={18} color="#fff" />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Log in" onPress={() => open('login')} style={({ pressed }) => [styles.have, pressed && styles.faded]}>
          <Text style={styles.haveText}>Already have an account?  <Text style={styles.haveLink}>Log In</Text></Text>
        </Pressable>
      </View>
    </SafeAreaView>
  )
}

function LoginForm({ open, email, emailField }) {
  const { login } = useSession()
  const [password, setPassword] = useState('')
  const { run, busy, error } = useAction()
  const submit = () => run(() => login(email, password))
  return (
    <>
      {emailField}
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry
        autoCapitalize="none" autoComplete="current-password" onSubmitEditing={submit} />
      <ErrorText>{error}</ErrorText>
      <Button title={busy ? 'Logging in…' : 'Log in'} onPress={submit} disabled={busy || !email || !password} />
      <Buttons>
        <Button quiet title="Register as a student" onPress={() => open('register')} />
        <Button quiet title="Forgot password" onPress={() => open('forgot')} />
      </Buttons>
      <Hint>Faculty and HOD accounts are created by the administrator.</Hint>
    </>
  )
}

function RegisterForm({ open, email, emailField }) {
  const [courses, setCourses] = useState([])
  const [name, setName] = useState('')
  const [registerNumber, setRegisterNumber] = useState('')
  const [password, setPassword] = useState('')
  const [courseId, setCourseId] = useState(null)
  const [semester, setSemester] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const { run, busy, error } = useAction()

  useEffect(() => {
    api('GET', '/courses').then(setCourses).catch((problem) => setLoadError(problem.message))
  }, [])

  function chooseCourse(id) {
    setCourseId(id)
    setSemester(null)
  }
  const submit = () => run(async () => {
    const data = { name, email, password, register_number: registerNumber, course_id: courseId, semester }
    await api('POST', '/register', { data })
    open('login', 'Your request was sent to the administrator. You can log in once they approve it.')
  })
  const ready = name.trim() && email && registerNumber.trim() && password.length >= 8 && courseId && semester

  return (
    <>
      <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" />
      {emailField}
      <Field label="Register number" value={registerNumber} onChangeText={setRegisterNumber} autoCapitalize="characters" autoCorrect={false} />
      <Field label="Password (at least 8 characters)" value={password} onChangeText={setPassword} secureTextEntry
        autoCapitalize="none" autoComplete="new-password" />
      <ClassFields courses={courses} courseId={courseId} semester={semester} onCourse={chooseCourse} onSemester={setSemester} />
      <ErrorText>{error ?? loadError}</ErrorText>
      <Buttons>
        <Button title="Register" onPress={submit} disabled={busy || !ready} />
        <Button quiet title="Back to login" onPress={() => open('login')} />
      </Buttons>
    </>
  )
}

function ForgotForm({ open, email, emailField }) {
  const { run, busy, error } = useAction()
  const submit = () => run(async () => {
    await api('POST', '/forgot-password', { data: { email } })
    open('login', 'If this email has an account, the administrator has been told. Ask them for your new password.')
  })
  return (
    <>
      {emailField}
      <ErrorText>{error}</ErrorText>
      <Buttons>
        <Button title="Ask for a new password" onPress={submit} disabled={busy || !email} />
        <Button quiet title="Back to login" onPress={() => open('login')} />
      </Buttons>
    </>
  )
}

const styles = themed(() => ({
  page: { flex: 1, backgroundColor: colors.page },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.panel },
  faded: { opacity: 0.7 },
  title: { color: colors.ink, fontFamily: serif, fontSize: 34, lineHeight: 42, marginTop: 24 },
  line: { color: colors.muted, fontSize: 16, marginTop: 4, marginBottom: 24 },

  welcome: { flex: 1, backgroundColor: '#0d1f17', overflow: 'hidden' },
  glow: { position: 'absolute', left: '10%', right: '-30%', bottom: '10%', aspectRatio: 1, borderRadius: 999, backgroundColor: '#143526' },
  welcomeBody: { flex: 1, padding: 24, width: '100%', maxWidth: 520, alignSelf: 'center' },
  brandText: { color: '#fff', fontFamily: serif, fontSize: 20 },
  headline: { color: '#fff', fontFamily: serif, fontSize: 42, lineHeight: 50, marginTop: 28 },
  tagline: { color: 'rgba(255,255,255,0.85)', fontSize: 16, lineHeight: 23, marginTop: 12, maxWidth: 320 },
  art: { flex: 1, minHeight: 200, marginVertical: 12, alignItems: 'center', justifyContent: 'center' },
  start: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 56, borderRadius: 16, backgroundColor: '#1d6b4a',
  },
  startText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  have: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  haveText: { color: 'rgba(255,255,255,0.85)', fontSize: 15 },
  haveLink: { color: '#e8d5a8', fontWeight: '700' },
}))
