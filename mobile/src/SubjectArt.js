// A subject's picture: its colour and an icon that fits its name.
import Ionicons from '@expo/vector-icons/Ionicons'
import { View } from 'react-native'
import { themed } from './theme'

// Greens and coffee browns, all dark enough for white text.
const COLORS = ['#0b3d2a', '#1f5a43', '#6b4a24', '#3d2a1c', '#2e4b2c', '#7a5a2e', '#14524a', '#5a3a22']

// Words in a subject's name, and the icon for them.
const ICONS = [
  [/data ?base|dbms|sql/i, 'server'],
  [/operating|os\b|system/i, 'hardware-chip'],
  [/network|communication|internet|iot/i, 'git-network'],
  [/math|statistic|calculus|algebra|discrete/i, 'calculator'],
  [/program|java|python|c\+\+|coding|software|web/i, 'code-slash'],
  [/machine learning|artificial|\bai\b|data science/i, 'sparkles'],
  [/security|cyber|crypt/i, 'shield-checkmark'],
  [/account|finance|econom|management|business/i, 'briefcase'],
  [/physics|chemistry|biology|science/i, 'flask'],
  [/english|language|writing/i, 'chatbubbles'],
]

export const subjectColor = (id) => COLORS[Number(id) % COLORS.length]
export const subjectIcon = (name = '') => ICONS.find(([words]) => words.test(name))?.[1] ?? 'book'

// Fills the width it is given, or is a square when `size` is set.
export default function SubjectArt({ id, name, size, height = size, iconSize = height * 0.42, style }) {
  return (
    <View style={[styles.art, { backgroundColor: subjectColor(id), height, width: size }, size && { borderRadius: size * 0.22 }, style]}>
      <View style={[styles.glow, { width: height * 1.3, height: height * 1.3, borderRadius: height, right: -height * 0.35, top: -height * 0.5 }]} />
      <View style={[styles.glow, { width: height, height, borderRadius: height, left: -height * 0.4, bottom: -height * 0.6 }]} />
      <Ionicons name={subjectIcon(name)} size={iconSize} color="#f3e3bd" />
    </View>
  )
}

const styles = themed(() => ({
  art: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  glow: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.09)' },
}))
