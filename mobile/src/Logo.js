// The app's logo. It is one colour, so it can be drawn in any.
import { Image } from 'react-native'
import { colors } from './theme'

const LARGE = require('../assets/logo.png')
// Its thin lines are a little thicker, so that they stay clear.
const SMALL = require('../assets/logo-small.png')

export default function Logo({ height, color = colors.ink }) {
  return <Image source={height > 60 ? LARGE : SMALL} accessible={false} resizeMode="contain" tintColor={color} style={{ height, width: height * 0.83 }} />
}
