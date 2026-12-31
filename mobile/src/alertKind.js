import { colors, onCard, wash } from './theme'

// Each kind of alert gets its own icon and colour (a hex colour or a name in the theme), recognised from its words.
const KINDS = [
  [/^Results are out/, 'trophy-outline', 'good'],
  [/^New exam/, 'checkbox-outline', '#8a6d2f'],
  [/teacher marked/, 'create-outline', '#2f5d50'],
  [/teacher answered/, 'chatbubble-ellipses-outline', '#2f5d50'],
  [/needs your approval/, 'hourglass-outline', 'fair'],
  [/ was approved\.$/, 'checkmark-circle-outline', 'good'],
  [/ was (rejected|declined)/, 'close-circle-outline', 'error'],
  [/^You now teach/, 'school-outline', '#3f5a4a'],
  [/ in .+: /, 'document-text-outline', '#1f4d3a'], // new or updated material
]
export const alertKind = (message) => {
  const found = KINDS.find(([words]) => words.test(message))
  const [, icon = 'notifications-outline', color = '#1f4d3a'] = found ?? []
  return color.startsWith('#')
    ? { icon, color: onCard(color), soft: wash(color) }
    : { icon, color: colors[color], soft: colors[`${color}Soft`] }
}
