import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Button from '../../Button'
import { averageOf } from '../../Quizzes'
import SubjectArt, { subjectColor } from '../../SubjectArt'
import { useLoad } from '../../hooks'
import { colors, onCard, serif, themed } from '../../theme'
import { Screen, plural } from '../../ui'

// Green from 75%, amber from 50%, red below: the same line the app uses for weak topics.
const grade = (percent) => {
  const { name, word } = percent >= 75 ? GOOD : percent >= 50 ? FAIR : LOW
  return { word, color: colors[name], soft: colors[`${name}Soft`] }
}
const quizzes = (n) => `${n} ${n === 1 ? 'quiz' : 'quizzes'}`
const GOOD = { name: 'good', word: 'Good' }
const FAIR = { name: 'fair', word: 'Fair' }
const LOW = { name: 'error', word: 'Needs work' }

export default function Progress() {
  const progress = useLoad('/me/progress')
  const { subjects = [], results = [] } = progress.data ?? {}
  const weak = subjects.flatMap((s) => s.topics.filter((t) => t.weak).map((t) => ({ ...t, subject: s })))

  return (
    <Screen
      waitFor={progress}
      onRefresh={progress.reload}
      hero={results.length > 0 && <Summary subjects={subjects} results={results} weak={weak} />}
    >
      {results.length === 0 ? <Empty /> : (
        <>
          {weak.length > 0 && (
            <Section title="Study these first" detail="Topics where you scored under 50%">
              {weak.map((topic) => <WeakTopic key={topic.id} topic={topic} />)}
            </Section>
          )}
          {subjects.length > 0 && (
            <Section title="By subject" detail="Tap a subject to see its topics">
              {subjects.map((subject) => <SubjectCard key={subject.id} subject={subject} />)}
            </Section>
          )}
          <Section title="Recent marks">
            <View style={styles.list}>
              {results.map((result, i) => <Result key={result.id} result={result} last={i === results.length - 1} />)}
            </View>
          </Section>
        </>
      )}
    </Screen>
  )
}

function Empty() {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name="trophy-outline" size={44} color={colors.accent} />
      </View>
      <Text accessibilityRole="header" style={styles.emptyTitle}>No marks yet</Text>
      <Text style={styles.emptyText}>
        Take a practice quiz or an exam in any subject. Your scores, strong subjects and the topics to revise will show up here.
      </Text>
      <Button title="Choose a subject" onPress={() => router.navigate('/')} />
    </View>
  )
}

function Summary({ subjects, results, weak }) {
  const average = averageOf(results)
  const best = [...subjects].sort((a, b) => b.percent - a.percent)[0]
  const g = grade(average)
  return (
    <View style={styles.summary}>
      <Text accessibilityRole="header" style={styles.headline}>Your Progress</Text>
      <Text style={styles.headlineNote}>The more you practise, the more you score!</Text>
      <View style={styles.summaryTop}>
        <View style={styles.summaryText}>
          <Text style={styles.summaryLabel}>Your average</Text>
          <Text style={styles.summaryValue} accessibilityLabel={`Your average: ${average} percent, ${g.word}`}>{average}%</Text>
          <Text style={styles.summaryNote}>from {results.length === 1 ? '1 quiz or exam' : `${results.length} quizzes and exams`}</Text>
        </View>
        <View style={[styles.badge, { backgroundColor: g.soft }]}>
          <Text style={[styles.badgeText, { color: g.color }]}>{g.word}</Text>
        </View>
      </View>
      <View style={styles.meter}>
        <View style={[styles.meterFill, { width: `${average}%` }]} />
      </View>
      <View style={styles.facts}>
        <Fact icon="ribbon-outline" label="Best subject" value={best ? best.name : '–'} />
        <Fact icon="alert-circle-outline" label="To revise" value={plural(weak.length, 'topic')} />
      </View>
    </View>
  )
}

const Fact = ({ icon, label, value }) => (
  <View style={styles.fact} accessible accessibilityLabel={`${label}: ${value}`}>
    <Ionicons name={icon} size={18} color="rgba(255,255,255,0.85)" />
    <View style={styles.factText}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue} numberOfLines={2}>{value}</Text>
    </View>
  </View>
)

const Section = ({ title, detail, children }) => (
  <View style={styles.section}>
    <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
    {detail ? <Text style={styles.sectionDetail}>{detail}</Text> : null}
    <View style={styles.sectionBody}>{children}</View>
  </View>
)

function WeakTopic({ topic }) {
  const ask = () => router.push({
    pathname: `/subject/${topic.subject.id}/ask`,
    params: { q: `Explain ${topic.name} simply, with an example.` },
  })
  return (
    <View style={styles.weak}>
      <View style={styles.weakText}>
        <Text style={styles.weakName}>{topic.name}</Text>
        <Text style={styles.weakSubject}>{topic.subject.name} · {topic.percent}%</Text>
        <Track percent={topic.percent} color={colors.error} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ask the assistant to explain ${topic.name}`}
        onPress={ask}
        style={({ pressed }) => [styles.weakButton, pressed && styles.pressed]}
      >
        <Ionicons name="sparkles" size={16} color={colors.onStatus} />
        <Text style={styles.weakButtonText}>Revise</Text>
      </Pressable>
    </View>
  )
}

function SubjectCard({ subject }) {
  const [open, setOpen] = useState(false)
  const color = subjectColor(subject.id)
  const g = grade(subject.percent)
  const hasTopics = subject.topics.length > 0
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={hasTopics ? { expanded: open } : undefined}
        accessibilityLabel={`${subject.name}: ${subject.percent}%, ${g.word}, ${quizzes(subject.quizzes)}`}
        onPress={() => (hasTopics ? setOpen(!open) : router.push(`/subject/${subject.id}`))}
        style={({ pressed }) => [styles.cardTop, pressed && styles.pressed]}
      >
        <SubjectArt id={subject.id} name={subject.name} size={52} />
        <View style={styles.cardText}>
          <Text style={styles.cardName} numberOfLines={3}>{subject.name}</Text>
          <Text style={styles.cardDetail}>{quizzes(subject.quizzes)}</Text>
        </View>
        <Text style={[styles.cardPercent, { color: g.color }]}>{subject.percent}%</Text>
        <Ionicons name={hasTopics ? (open ? 'chevron-up' : 'chevron-down') : 'chevron-forward'} size={20} color={colors.muted} />
      </Pressable>
      <View style={styles.cardTrack}><Track percent={subject.percent} color={onCard(color)} /></View>
      {open && (
        <View style={styles.topics}>
          {subject.topics.map((topic) => {
            const t = grade(topic.percent)
            return (
              <View key={topic.id} style={styles.topic} accessible accessibilityLabel={`${topic.name}: ${topic.percent}%, ${t.word}`}>
                <View style={styles.topicLine}>
                  <Text style={styles.topicName}>{topic.name}</Text>
                  <Text style={[styles.topicPercent, { color: t.color }]}>{topic.percent}%</Text>
                </View>
                <Track percent={topic.percent} color={t.color} thin />
              </View>
            )
          })}
          <Pressable accessibilityRole="link" onPress={() => router.push(`/subject/${subject.id}`)} style={styles.open}>
            <Text style={[styles.openText, { color: onCard(color) }]}>Open {subject.name}</Text>
            <Ionicons name="arrow-forward" size={16} color={onCard(color)} />
          </Pressable>
        </View>
      )}
    </View>
  )
}

function Result({ result, last }) {
  const g = grade(result.percent)
  const date = new Date(result.submitted_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${result.title}, ${result.practice ? 'practice' : 'exam'}, ${result.score} out of ${result.total}, ${date}`}
      onPress={() => router.push(`/attempt/${result.id}`)}
      style={({ pressed }) => [styles.result, !last && styles.resultLine, pressed && styles.pressed]}
    >
      <View style={[styles.score, { backgroundColor: g.soft }]}>
        <Text style={[styles.scoreText, { color: g.color }]}>{result.percent}%</Text>
      </View>
      <View style={styles.cardText}>
        <Text style={styles.resultTitle} numberOfLines={2}>{result.title}</Text>
        <Text style={styles.cardDetail}>
          {result.practice ? 'Practice' : 'Exam'} · {result.score} / {result.total} · {date}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.muted} />
    </Pressable>
  )
}

const Track = ({ percent, color, thin }) => (
  <View style={[styles.track, thin && styles.thin]}>
    <View style={[styles.fill, thin && styles.thin, { width: `${percent}%`, backgroundColor: color }]} />
  </View>
)

const shadow = { boxShadow: [{ offsetX: 0, offsetY: 2, blurRadius: 8, color: 'rgba(27,35,48,0.08)' }] }
const card = () => ({ backgroundColor: colors.card, borderRadius: 16, ...shadow })

const styles = themed(() => ({
  pressed: { opacity: 0.7 },
  empty: { alignItems: 'center', paddingTop: 48, paddingHorizontal: 12, gap: 12 },
  emptyIcon: {
    width: 96, height: 96, borderRadius: 48, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 8,
  },
  emptyTitle: { color: colors.ink, fontSize: 22, fontWeight: '600' },
  emptyText: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center', marginBottom: 8 },

  summary: { backgroundColor: colors.hero, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, padding: 20, paddingTop: 4, gap: 14 },
  headline: { color: '#fff', fontFamily: serif, fontSize: 30, textAlign: 'center' },
  headlineNote: { color: 'rgba(255,255,255,0.85)', fontSize: 14, textAlign: 'center', marginTop: -8, marginBottom: 4 },
  summaryTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  summaryText: { flex: 1 },
  summaryLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: '600' },
  summaryValue: { color: '#fff', fontSize: 48, fontWeight: '700', lineHeight: 56 },
  summaryNote: { color: 'rgba(255,255,255,0.85)', fontSize: 14 },
  badge: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 },
  badgeText: { fontSize: 13, fontWeight: '700' },
  meter: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  meterFill: { height: 8, borderRadius: 4, backgroundColor: '#fff' },
  facts: { flexDirection: 'row', gap: 10 },
  fact: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)' },
  factText: { flex: 1 },
  factLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 12 },
  factValue: { color: '#fff', fontSize: 15, fontWeight: '600' },

  section: { marginTop: 24 },
  sectionTitle: { color: colors.ink, fontSize: 19, fontWeight: '600' },
  sectionDetail: { color: colors.muted, fontSize: 14, marginTop: 2 },
  sectionBody: { marginTop: 12, gap: 10 },

  weak: { ...card(), flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  weakText: { flex: 1, gap: 4 },
  weakName: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  weakSubject: { color: colors.muted, fontSize: 13 },
  weakButton: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.error,
  },
  weakButtonText: { color: colors.onStatus, fontSize: 14, fontWeight: '600' },

  card: { ...card(), overflow: 'hidden' },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  cardText: { flex: 1 },
  cardName: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  cardDetail: { color: colors.muted, fontSize: 13, marginTop: 2 },
  cardPercent: { fontSize: 20, fontWeight: '700' },
  cardTrack: { paddingHorizontal: 14, paddingBottom: 14 },
  topics: { borderTopWidth: 1, borderColor: colors.line, padding: 14, gap: 12, backgroundColor: colors.inset },
  topic: { gap: 6 },
  topicLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  topicName: { color: colors.ink, fontSize: 15, flex: 1 },
  topicPercent: { fontSize: 14, fontWeight: '700' },
  open: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40 },
  openText: { fontSize: 14, fontWeight: '600' },

  list: { ...card(), overflow: 'hidden' },
  result: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  resultLine: { borderBottomWidth: 1, borderColor: colors.line },
  score: { width: 56, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  scoreText: { fontSize: 15, fontWeight: '700' },
  resultTitle: { color: colors.ink, fontSize: 15, fontWeight: '600' },

  track: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden' },
  thin: { height: 6, borderRadius: 3 },
  fill: { height: 8, borderRadius: 4 },
}))
