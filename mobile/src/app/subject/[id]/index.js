import Ionicons from '@expo/vector-icons/Ionicons'
import { Stack, router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import SubjectArt, { subjectColor } from '../../../SubjectArt'
import { useLoad } from '../../../hooks'
import { useSession } from '../../../session'
import { colors, onCard, themed, wash } from '../../../theme'
import { Screen } from '../../../ui'

export default function Subject() {
  const { id } = useLocalSearchParams()
  const { role } = useSession().user
  const student = role === 'student'
  const subject = useLoad(`/subjects/${id}`)
  const chats = useLoad(student ? `/subjects/${id}/chats` : null)
  const progress = useLoad(student ? '/me/progress' : null)
  const { name = '', course, semester, teaches, teachers = [] } = subject.data ?? {}
  const banner = subjectColor(id)
  const color = onCard(banner) // for text and icons
  const to = (page) => `/subject/${id}/${page}`
  const marks = progress.data?.subjects.find((s) => String(s.id) === String(id))
  const weak = marks?.topics.filter((t) => t.weak) ?? []

  const tiles = [
    ['folder-open-outline', 'Study material', 'Notes, syllabus and papers', 'material', true],
    ['checkbox-outline', 'Quizzes and exams', 'Practise and take exams', 'quizzes', true],
    ['pin-outline', 'Pinned answers', 'Answers pinned by teachers', 'pinned', true],
    ['thumbs-up-outline', 'Your feedback', 'Answers you rated', 'feedback', student],
    ['chatbox-ellipses-outline', 'Review answers', 'Correct and pin answers', 'review', teaches],
    ['list-outline', 'Topics', 'The subject’s topics', 'topics', teaches],
    ['bar-chart-outline', 'Class performance', 'How the class is doing', 'performance', !student],
    ['people-outline', 'Teachers', 'Choose who teaches it', 'teachers', role === 'admin'],
    ['create-outline', 'Edit subject', 'Name, course and semester', 'edit', role === 'admin'],
  ].filter((tile) => tile[4])

  return (
    <Screen
      title={name}
      hero={subject.data && <Cover id={id} name={name} />}
      waitFor={subject}
      onRefresh={() => Promise.all([subject.reload(), chats.reload(), progress.reload()])}
    >
      <Stack.Screen options={{ headerTitle: '', headerColor: banner }} />
      <Text accessibilityRole="header" style={styles.name}>{name}</Text>
      <Text style={styles.about}>{course}, semester {semester}</Text>
      <Text style={styles.about}>{teachers.length ? `Taught by ${teachers.map((t) => t.name).join(', ')}` : 'No teacher yet'}</Text>

      <AskBox subjectId={id} color={color} banner={banner} lastChat={chats.data?.[0]} />

      {student && progress.data && (
        <View style={styles.stats}>
          <Stat value={marks ? `${marks.percent}%` : '–'} label="Average" color={color} />
          <Stat value={String(marks?.quizzes ?? 0)} label={marks?.quizzes === 1 ? 'Quiz done' : 'Quizzes done'} color={color} />
          <Stat value={String(weak.length)} label={weak.length === 1 ? 'Weak topic' : 'Weak topics'} color={weak.length ? colors.error : color} />
        </View>
      )}

      {weak.length > 0 && (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Revise these</Text>
          <View style={styles.chips}>
            {weak.map((topic) => (
              <Pressable
                key={topic.id}
                accessibilityRole="link"
                accessibilityLabel={`Ask the assistant to explain ${topic.name}, your score ${topic.percent}%`}
                onPress={() => router.push({ pathname: to('ask'), params: { q: `Explain ${topic.name} simply, with an example.` } })}
                style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
              >
                <Ionicons name="sparkles-outline" size={16} color={colors.error} />
                <Text style={styles.chipText}>{topic.name} · {topic.percent}%</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <View style={styles.grid}>
        {tiles.map(([icon, title, detail, page]) => (
          <Tile key={page} icon={icon} title={title} detail={detail} color={color} soft={wash(banner)} onPress={() => router.push(to(page))} />
        ))}
      </View>
    </Screen>
  )
}

// The subject's picture, with the page's rounded top over its lower edge.
const Cover = ({ id, name }) => (
  <View>
    <SubjectArt id={id} name={name} height={190} iconSize={96} style={styles.cover} />
    <View style={styles.sheet} />
  </View>
)

// Type a doubt here; it opens the assistant and asks it straight away.
function AskBox({ subjectId, color, banner, lastChat }) {
  const [question, setQuestion] = useState('')
  const ready = question.trim().length >= 3
  const send = () => {
    if (!ready) return
    router.push({ pathname: `/subject/${subjectId}/ask`, params: { q: question.trim() } })
    setQuestion('')
  }
  return (
    <View style={styles.ask}>
      <View style={styles.askTop}>
        <View style={[styles.askIcon, { backgroundColor: wash(banner) }]}>
          <Ionicons name="sparkles" size={20} color={color} />
        </View>
        <View style={styles.askText}>
          <Text style={styles.askTitle}>Ask the AI assistant</Text>
          <Text style={styles.askDetail}>Answers come only from this subject’s notes, with the page</Text>
        </View>
      </View>
      <View style={styles.askRow}>
        <TextInput
          accessibilityLabel="Your question"
          placeholder="Type a doubt…"
          placeholderTextColor={colors.muted}
          value={question}
          onChangeText={setQuestion}
          returnKeyType="send"
          onSubmitEditing={send}
          maxLength={2000}
          style={styles.askInput}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ask"
          accessibilityState={{ disabled: !ready }}
          disabled={!ready}
          onPress={send}
          style={({ pressed }) => [styles.send, { backgroundColor: banner }, (!ready || pressed) && styles.faded]}
        >
          <Ionicons name="arrow-up" size={22} color="#fff" />
        </Pressable>
      </View>
      <View style={styles.askLinks}>
        {lastChat && (
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push(`/subject/${subjectId}/ask?chat=${lastChat.id}`)}
            style={({ pressed }) => [styles.askLink, pressed && styles.pressed]}
          >
            <Ionicons name="time-outline" size={16} color={color} />
            <Text style={[styles.askLinkText, { color }]} numberOfLines={1}>Continue: {lastChat.title}</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push(`/subject/${subjectId}/ask`)}
          style={({ pressed }) => [styles.askLink, pressed && styles.pressed]}
        >
          <Ionicons name="chatbubbles-outline" size={16} color={color} />
          <Text style={[styles.askLinkText, { color }]}>{lastChat ? 'All chats' : 'Open the assistant'}</Text>
        </Pressable>
      </View>
    </View>
  )
}

const Stat = ({ value, label, color }) => (
  <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value === '–' ? 'none yet' : value}`}>
    <Text style={[styles.statValue, { color }]}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
)

const Tile = ({ icon, title, detail, color, soft, onPress }) => (
  <Pressable
    accessibilityRole="link"
    accessibilityLabel={`${title}. ${detail}`}
    onPress={onPress}
    style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
  >
    <View style={[styles.tileIcon, { backgroundColor: soft }]}>
      <Ionicons name={icon} size={22} color={color} />
    </View>
    <Text style={styles.tileTitle}>{title}</Text>
    <Text style={styles.tileDetail}>{detail}</Text>
  </Pressable>
)

const card = () => ({
  backgroundColor: colors.card, borderRadius: 16,
  boxShadow: [{ offsetX: 0, offsetY: 2, blurRadius: 8, color: 'rgba(27,35,48,0.08)' }],
})

const styles = themed(() => ({
  cover: { paddingBottom: 28 },
  sheet: { height: 28, marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: colors.page },
  name: { color: colors.ink, fontSize: 25, fontWeight: '700', lineHeight: 32, marginTop: -8, marginBottom: 6 },
  about: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  pressed: { opacity: 0.7 },
  faded: { opacity: 0.45 },
  ask: { ...card(), padding: 16, marginTop: 16, marginBottom: 16, gap: 12 },
  askTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  askIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  askText: { flex: 1 },
  askTitle: { color: colors.ink, fontSize: 17, fontWeight: '600' },
  askDetail: { color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  askRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  askInput: {
    flex: 1, minWidth: 0, minHeight: 48, borderRadius: 14, paddingHorizontal: 16, fontSize: 16, color: colors.ink, backgroundColor: colors.panel,
  },
  send: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  askLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  askLink: {
    flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%', minHeight: 36,
    paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.line,
  },
  askLinkText: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  stats: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  stat: { ...card(), flex: 1, paddingVertical: 14, paddingHorizontal: 10, alignItems: 'center' },
  statValue: { fontSize: 24, fontWeight: '700' },
  statLabel: { color: colors.muted, fontSize: 13, marginTop: 2, textAlign: 'center' },
  section: { marginBottom: 16 },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '600', marginBottom: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14,
    borderRadius: 20, backgroundColor: colors.errorSoft,
  },
  chipText: { color: colors.error, fontSize: 14, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { ...card(), flexBasis: '47%', flexGrow: 1, padding: 16, gap: 4 },
  tileIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  tileTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  tileDetail: { color: colors.muted, fontSize: 13, lineHeight: 18 },
}))
