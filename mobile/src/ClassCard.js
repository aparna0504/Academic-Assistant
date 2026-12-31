// A subject in the two-column grid on Home.
import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import SubjectArt from './SubjectArt'
import { colors, themed, useLook } from './theme'

// `progress` is the student's own { percent, weak } for the subject, null before any marks, and undefined for staff.
export default function ClassCard({ id, name, detail, progress }) {
  useLook()
  const line = progress === undefined ? detail : progress ? `Average ${progress.percent}%` : 'No marks yet'
  const weak = progress?.weak ? `${progress.weak} weak topic${progress.weak === 1 ? '' : 's'}` : null
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={[name, line, weak].filter(Boolean).join(', ')}
      onPress={() => router.push(`/subject/${id}`)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <SubjectArt id={id} name={name} height={104} />
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={3}>{name}</Text>
        <View style={styles.foot}>
          <View style={styles.lines}>
            <Text style={styles.detail} numberOfLines={2}>{line}</Text>
            {weak && <Text style={styles.weak}>{weak}</Text>}
          </View>
          <View style={styles.go}><Ionicons name="arrow-forward" size={16} color={colors.onAccent} /></View>
        </View>
      </View>
    </Pressable>
  )
}

const styles = themed(() => ({
  card: {
    flexBasis: '46%', flexGrow: 1, maxWidth: '50%', borderRadius: 16, backgroundColor: colors.card, overflow: 'hidden',
    boxShadow: [{ offsetX: 0, offsetY: 2, blurRadius: 10, color: 'rgba(20,32,26,0.08)' }],
  },
  pressed: { opacity: 0.8 },
  body: { flexGrow: 1, padding: 12, gap: 8, justifyContent: 'space-between' },
  name: { color: colors.ink, fontSize: 15, fontWeight: '600', lineHeight: 20 },
  foot: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  lines: { flex: 1 },
  detail: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  weak: { color: colors.error, fontSize: 13, fontWeight: '600' },
  go: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
}))
