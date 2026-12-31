// The logo coming together when the app is opened. It covers the app until `ready`, then fades away.
import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, Platform, View } from 'react-native'
import { serif, themed } from './theme'

// The parts of the logo, all drawn on the same size of picture, and where each one comes from.
const PARTS = [
  { source: require('../assets/logo-left.png'), x: -90, y: -30 },
  { source: require('../assets/logo-right.png'), x: 90, y: -30 },
  { source: require('../assets/logo-a.png'), x: 0, y: 90 },
]
const useNativeDriver = Platform.OS !== 'web'
const CREAM = '#f3e3bd'

export default function Opening({ ready, onDone }) {
  const [parts] = useState(() => PARTS.map(() => new Animated.Value(0)))
  const [pop] = useState(() => new Animated.Value(1))
  const [name] = useState(() => new Animated.Value(0))
  const [leave] = useState(() => new Animated.Value(0))
  const [still, setStill] = useState(false) // the phone is set to reduce motion, so things only fade
  const [played, setPlayed] = useState(false)
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone })

  useEffect(() => {
    let stopped = false
    let animation
    const to = (value, toValue, duration, easing = Easing.out(Easing.cubic)) => Animated.timing(value, { toValue, duration, easing, useNativeDriver })
    async function play() {
      const reduce = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false)
      if (stopped) return
      setStill(reduce)
      animation = Animated.sequence([
        Animated.stagger(reduce ? 0 : 160, parts.map((part) => to(part, 1, 620))),
        Animated.parallel([
          reduce ? Animated.delay(0) : Animated.sequence([to(pop, 1.1, 160), to(pop, 1, 260, Easing.out(Easing.back(2)))]),
          to(name, 1, 420),
        ]),
        Animated.delay(450),
      ])
      animation.start(({ finished }) => finished && setPlayed(true))
    }
    play()
    return () => { stopped = true; animation?.stop() }
  }, [parts, pop, name])

  useEffect(() => {
    if (!played || !ready) return undefined
    const animation = Animated.timing(leave, { toValue: 1, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver })
    animation.start(({ finished }) => finished && done.current())
    return () => animation.stop()
  }, [played, ready, leave])

  const between = (value, from, to) => value.interpolate({ inputRange: [0, 1], outputRange: [from, to] })
  return (
    <Animated.View accessible accessibilityLabel="Academic Assistant is opening" style={[styles.cover, { opacity: between(leave, 1, 0) }]}>
      <Animated.View style={[styles.logo, { transform: [{ scale: still ? 1 : Animated.multiply(pop, between(leave, 1, 1.25)) }] }]}>
        {PARTS.map(({ source, x, y }, i) => (
          <Animated.Image
            key={i}
            source={source}
            tintColor={CREAM}
            style={[styles.part, {
              opacity: parts[i],
              transform: still ? [] : [{ translateX: between(parts[i], x, 0) }, { translateY: between(parts[i], y, 0) }],
            }]}
          />
        ))}
      </Animated.View>
      <Animated.View style={{ opacity: name, transform: still ? [] : [{ translateY: between(name, 14, 0) }] }}>
        <Animated.Text style={styles.name}>Academic Assistant</Animated.Text>
        <View style={styles.line} />
      </Animated.View>
    </Animated.View>
  )
}

const styles = themed(() => ({
  cover: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', gap: 28, backgroundColor: '#0b3d2a' },
  logo: { width: 125, height: 150 },
  part: { position: 'absolute', width: 125, height: 150 },
  name: { color: '#fff', fontFamily: serif, fontSize: 24, textAlign: 'center' },
  line: { width: 48, height: 1, backgroundColor: CREAM, alignSelf: 'center', marginTop: 14 },
}))
