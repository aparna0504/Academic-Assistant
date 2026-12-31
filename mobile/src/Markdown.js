// Draws the Markdown that Claude writes: paragraphs, headings, lists, tables and code.
import { lexer } from 'marked'
import { ScrollView, Text, View } from 'react-native'
import { colors, themed } from './theme'

export default function Markdown({ children, onLink }) {
  return <Blocks tokens={lexer(children)} onLink={onLink} />
}

function Blocks({ tokens, onLink }) {
  return tokens.map((token, i) => <Block key={i} token={token} onLink={onLink} />)
}

function Block({ token, onLink }) {
  const inline = (tokens) => <Inline tokens={tokens} onLink={onLink} />
  switch (token.type) {
    case 'space':
      return null
    case 'heading':
      return <Text style={[styles.text, styles.heading]}>{inline(token.tokens)}</Text>
    case 'list':
      return token.items.map((item, i) => (
        <View key={i} style={styles.item}>
          <Text style={styles.text}>{token.ordered ? `${Number(token.start) + i}.` : '•'}</Text>
          <View style={styles.itemBody}><Blocks tokens={item.tokens} onLink={onLink} /></View>
        </View>
      ))
    case 'table':
      return (
        <ScrollView horizontal style={styles.table}>
          <View>
            {[token.header, ...token.rows].map((row, i) => (
              <View key={i} style={[styles.row, i === 0 && styles.header]}>
                {row.map((cell, j) => (
                  <Text key={j} style={[styles.text, styles.cell, i === 0 && styles.bold]}>{inline(cell.tokens)}</Text>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      )
    case 'code':
      return (
        <ScrollView horizontal style={styles.codeBlock}>
          <Text style={styles.code}>{token.text}</Text>
        </ScrollView>
      )
    case 'blockquote':
      return <View style={styles.quote}><Blocks tokens={token.tokens} onLink={onLink} /></View>
    case 'hr':
      return <View style={styles.rule} />
    default:
      return <Text style={styles.text}>{token.tokens ? inline(token.tokens) : token.raw}</Text>
  }
}

function Inline({ tokens, onLink }) {
  return tokens.map((token, i) => {
    const children = token.tokens ? <Inline tokens={token.tokens} onLink={onLink} /> : token.text
    switch (token.type) {
      case 'strong':
        return <Text key={i} style={styles.bold}>{children}</Text>
      case 'em':
        return <Text key={i} style={styles.italic}>{children}</Text>
      case 'codespan':
        return <Text key={i} style={styles.code}>{children}</Text>
      case 'link':
        return (
          <Text key={i} style={styles.link} accessibilityRole="link" onPress={() => onLink(token.href)}>
            {' '}{children}{' '}
          </Text>
        )
      case 'br':
        return '\n'
      default:
        return <Text key={i}>{children ?? token.raw}</Text>
    }
  })
}

const styles = themed(() => ({
  text: { color: colors.ink, fontSize: 16, lineHeight: 24, marginBottom: 8 },
  heading: { fontSize: 18, fontWeight: '700', marginTop: 8 },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  link: { color: colors.accent, backgroundColor: colors.accentSoft, fontWeight: '700', fontSize: 14 },
  item: { flexDirection: 'row', gap: 8, paddingLeft: 4 },
  itemBody: { flex: 1 },
  table: { marginBottom: 12 },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.line },
  header: { backgroundColor: colors.panel },
  cell: { width: 160, padding: 8, marginBottom: 0 },
  codeBlock: { backgroundColor: colors.panel, borderRadius: 6, padding: 10, marginBottom: 12 },
  code: { fontFamily: 'monospace', fontSize: 14, color: colors.ink },
  quote: { borderRadius: 6, backgroundColor: colors.panel, padding: 10, marginBottom: 12 },
  rule: { height: 1, backgroundColor: colors.line, marginVertical: 12 },
}))
