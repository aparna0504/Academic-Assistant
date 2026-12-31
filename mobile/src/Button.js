import { Pressable, Text } from 'react-native'
import { colors, themed } from './theme'

// `quiet` is for anything that isn't the main action on the screen.
export default function Button({ title, onPress, disabled, quiet }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, quiet && styles.quiet, (disabled || pressed) && styles.faded]}
    >
      <Text style={[styles.text, quiet && styles.quietText]}>{title}</Text>
    </Pressable>
  )
}

const styles = themed(() => ({
  button: {
    backgroundColor: colors.accent, borderColor: colors.accent, borderWidth: 1, borderRadius: 14,
    paddingVertical: 13, paddingHorizontal: 22, alignItems: 'center',
  },
  quiet: { backgroundColor: colors.card, borderColor: colors.border },
  faded: { opacity: 0.55 },
  text: { color: colors.onAccent, fontSize: 16, fontWeight: '600' },
  quietText: { color: colors.accent },
}))
