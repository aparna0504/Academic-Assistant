import Ionicons from '@expo/vector-icons/Ionicons'
import Constants from 'expo-constants'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import { initialsOf } from '../../AppHeader'
import Button from '../../Button'
import Logo from '../../Logo'
import { api } from '../../api'
import { useAction } from '../../hooks'
import { useSession } from '../../session'
import { LOOKS, colors, setLook, themed, useLook } from '../../theme'
import { Choices, ErrorText, Screen, confirm } from '../../ui'

const ROLES = {
  student: ['Student', 'school'],
  faculty: ['Faculty', 'easel'],
  hod: ['Head of department', 'ribbon'],
  admin: ['Administrator', 'shield-checkmark'],
}

export default function Account() {
  const { user, logout } = useSession()
  const { look } = useLook()
  const [open, setOpen] = useState(null) // the setting being edited
  const toggle = (which) => setOpen(open === which ? null : which)

  return (
    <Screen hero={<Profile user={user} />}>
      <View>
        <Setting icon="person-outline" title="Name" value={user.name} open={open === 'name'} onPress={() => toggle('name')}>
          <NameForm onDone={() => setOpen(null)} />
        </Setting>
        <Setting icon="contrast-outline" title="Appearance" value={LOOKS.find((l) => l.value === look).label} open={open === 'look'} onPress={() => toggle('look')}>
          <Choices options={LOOKS} value={look} onChange={setLook} />
        </Setting>
        <Setting icon="lock-closed-outline" title="Password" value="Change your password" open={open === 'password'} onPress={() => toggle('password')} last={user.role !== 'student'}>
          <PasswordForm />
        </Setting>
        {user.role === 'student' && (
          <Setting
            icon="calendar-outline"
            title="Class"
            value={[user.course, user.semester && `Semester ${user.semester}`].filter(Boolean).join(' · ') || 'Not chosen'}
            hint="Change it on Home"
            onPress={() => router.navigate('/')}
            last
          />
        )}
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => confirm('Log out of Academic Assistant?', 'Log out', logout)}
        style={({ pressed }) => [styles.logout, pressed && styles.pressed]}
      >
        <Ionicons name="log-out-outline" size={20} color={colors.accent} />
        <Text style={styles.logoutText}>Log Out</Text>
      </Pressable>

      <View style={styles.logo}><Logo height={46} /></View>
      <Text style={styles.version}>Academic Assistant · version {Constants.expoConfig?.version ?? '1.0.0'}</Text>
    </Screen>
  )
}

function Profile({ user }) {
  const [role, icon] = ROLES[user.role] ?? [user.role, 'person']
  const student = user.role === 'student'
  const line = student
    ? [user.course, user.semester && `Semester ${user.semester}`].filter(Boolean).join(' · ') || 'No class chosen'
    : user.course ?? 'Academic Assistant'
  return (
    <View style={styles.profile}>
      <View style={styles.person}>
        <View style={styles.avatar}><Text style={styles.initials}>{initialsOf(user)}</Text></View>
        <View style={styles.settingText}>
          <Text accessibilityRole="header" style={styles.name}>{user.name}</Text>
          <Text style={styles.email} selectable>{user.email}</Text>
        </View>
      </View>
      <Pressable
        accessibilityRole={student ? 'link' : undefined}
        accessibilityLabel={`${role}, ${line}${student ? '. Open your progress' : ''}`}
        disabled={!student}
        onPress={() => router.navigate('/progress')}
        style={({ pressed }) => [styles.role, pressed && styles.pressed]}
      >
        <Ionicons name={icon} size={28} color="#e8d5a8" />
        <View style={styles.settingText}>
          <Text style={styles.roleName}>{role}</Text>
          <Text style={styles.roleLine}>{line}</Text>
        </View>
        {student && <Ionicons name="chevron-forward" size={20} color="#fff" />}
      </Pressable>
    </View>
  )
}

// A row in the settings list. With children it opens in place to show them.
function Setting({ icon, title, value, hint, open, onPress, last, children }) {
  return (
    <View style={!last && styles.line}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={children ? { expanded: !!open } : undefined}
        accessibilityLabel={`${title}: ${value}${hint ? `. ${hint}` : ''}`}
        onPress={onPress}
        style={({ pressed }) => [styles.setting, pressed && styles.pressed]}
      >
        <Ionicons name={icon} size={24} color={colors.ink} />
        <View style={styles.settingText}>
          <Text style={styles.settingTitle}>{title}</Text>
          <Text style={styles.settingValue} numberOfLines={1}>{value}</Text>
          {hint ? <Text style={styles.settingHint}>{hint}</Text> : null}
        </View>
        <Ionicons name={children ? (open ? 'chevron-up' : 'chevron-down') : 'chevron-forward'} size={20} color={colors.muted} />
      </Pressable>
      {open && <View style={styles.form}>{children}</View>}
    </View>
  )
}

function NameForm({ onDone }) {
  const { user, refresh } = useSession()
  const [name, setName] = useState(user.name)
  const { run, busy, error } = useAction()
  const save = () => run(async () => {
    await api('PUT', '/me', { data: { name } })
    await refresh()
    onDone()
  })
  return (
    <>
      <Input label="Your name" value={name} onChangeText={setName} autoComplete="name" autoFocus />
      <ErrorText>{error}</ErrorText>
      <Button title={busy ? 'Saving…' : 'Save name'} onPress={save} disabled={busy || !name.trim() || name.trim() === user.name} />
    </>
  )
}

function PasswordForm() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [done, setDone] = useState(false)
  const { run, busy, error } = useAction()
  const change = () => run(async () => {
    setDone(false)
    await api('PUT', '/me/password', { data: { current, new: next } })
    setCurrent('')
    setNext('')
    setDone(true)
  })
  const long = next.length >= 8
  return (
    <>
      <Input label="Current password" value={current} onChangeText={setCurrent} secret autoComplete="current-password" />
      <Input label="New password" value={next} onChangeText={setNext} secret autoComplete="new-password" />
      <View style={styles.rule}>
        <Ionicons name={long ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={long ? colors.good : colors.muted} />
        <Text style={[styles.ruleText, long && styles.ruleMet]}>At least 8 characters</Text>
      </View>
      <ErrorText>{error}</ErrorText>
      {done && (
        <View style={styles.done} accessibilityRole="alert">
          <Ionicons name="checkmark-circle" size={18} color={colors.good} />
          <Text style={styles.doneText}>Your password was changed.</Text>
        </View>
      )}
      <Button title={busy ? 'Changing…' : 'Change password'} onPress={change} disabled={busy || !current || !long} />
    </>
  )
}

// A text box with its label above. `secret` hides what is typed, with a button to show it.
function Input({ label, secret, ...input }) {
  const [shown, setShown] = useState(false)
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputBox}>
        <TextInput
          accessibilityLabel={label}
          secureTextEntry={secret && !shown}
          autoCapitalize={secret ? 'none' : 'words'}
          style={styles.input}
          {...input}
        />
        {secret && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            hitSlop={8}
            onPress={() => setShown(!shown)}
            style={styles.eye}
          >
            <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={22} color={colors.muted} />
          </Pressable>
        )}
      </View>
    </View>
  )
}

const styles = themed(() => ({
  pressed: { opacity: 0.7 },
  profile: {
    backgroundColor: colors.hero, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 20, gap: 20,
  },
  person: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatar: {
    width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e8d5a8', borderWidth: 3, borderColor: '#fff',
  },
  initials: { color: '#0b3d2a', fontSize: 27, fontWeight: '700' },
  name: { color: '#fff', fontSize: 21, fontWeight: '700' },
  email: { color: 'rgba(255,255,255,0.85)', fontSize: 15, marginTop: 3 },
  role: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, backgroundColor: colors.heroSoft },
  roleName: { color: '#fff', fontSize: 16, fontWeight: '600' },
  roleLine: { color: 'rgba(255,255,255,0.88)', fontSize: 14, marginTop: 2 },

  line: { borderBottomWidth: 1, borderColor: colors.line },
  setting: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 14, paddingHorizontal: 4, minHeight: 64 },
  settingText: { flex: 1 },
  settingTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  settingValue: { color: colors.muted, fontSize: 14, marginTop: 2 },
  settingHint: { color: colors.accent, fontSize: 13, marginTop: 2 },
  form: { padding: 16, gap: 4, marginBottom: 14, borderRadius: 14, backgroundColor: colors.card },
  field: { marginBottom: 10 },
  label: { color: colors.ink, fontSize: 14, fontWeight: '600', marginBottom: 6 },
  inputBox: {
    flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.card,
  },
  input: { flex: 1, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.ink },
  eye: { paddingHorizontal: 14, paddingVertical: 10 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  ruleText: { color: colors.muted, fontSize: 13 },
  ruleMet: { color: colors.good, fontWeight: '600' },
  done: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  doneText: { color: colors.good, fontSize: 14, fontWeight: '600' },

  logout: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 50, marginTop: 24, borderRadius: 25, backgroundColor: colors.panel,
  },
  logoutText: { color: colors.accent, fontSize: 16, fontWeight: '600' },
  version: { color: colors.muted, fontSize: 13, textAlign: 'center', marginTop: 10 },
  logo: { alignItems: 'center', marginTop: 28 },
}))
