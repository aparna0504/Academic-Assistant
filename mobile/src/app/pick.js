// Chooses the subject for a shortcut on Home, such as Ask AI. `page` is the subject's page to open.
import { Stack, router, useLocalSearchParams } from 'expo-router'
import { useCourse } from '../CoursePicker'
import SubjectArt from '../SubjectArt'
import { useLoad } from '../hooks'
import { Hint, Row, Screen } from '../ui'

const PAGES = {
  ask: ['Ask AI', 'Choose the subject your question is about.'],
  material: ['Notes', 'Choose a subject to see its notes.'],
  review: ['Review answers', 'Choose a subject you teach.'],
  performance: ['Class performance', 'Choose a subject to see how the class is doing.'],
}

export default function Pick() {
  const { page } = useLocalSearchParams()
  const [title, hint] = PAGES[page] ?? PAGES.material
  const target = PAGES[page] ? page : 'material'
  const subjects = useLoad('/subjects')
  const list = (subjects.data ?? []).filter((s) => target !== 'review' || s.teaches)
  const { inCourse, buttons } = useCourse(list)
  return (
    <Screen title={title} waitFor={subjects}>
      <Stack.Screen options={{ title }} />
      <Hint>{list.length ? hint : 'There are no subjects to choose yet.'}</Hint>
      {buttons}
      {inCourse.map((s) => (
        <Row
          key={s.id}
          art={<SubjectArt id={s.id} name={s.name} size={60} />}
          title={s.name}
          detail={`${s.course}, semester ${s.semester}`}
          onPress={() => router.replace(`/subject/${s.id}/${target}`)}
        />
      ))}
    </Screen>
  )
}
