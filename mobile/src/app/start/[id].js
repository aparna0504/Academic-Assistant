import { router, useLocalSearchParams } from 'expo-router'
import { useEffect } from 'react'
import Button from '../../Button'
import { api } from '../../api'
import { useAction, useLoad } from '../../hooks'
import { Body, Buttons, ErrorText, Heading, Hint, Screen, plural } from '../../ui'

// What a student reads before the clock starts.
export default function Instructions() {
  const { id } = useLocalSearchParams()
  const quizzes = useLoad('/me/quizzes')
  const quiz = quizzes.data?.find((q) => String(q.id) === id)
  const { run, busy, error } = useAction()

  // Already started, for example in an earlier visit: carry on with it.
  const started = quiz?.attempt_id
  useEffect(() => { if (started) router.replace(`/attempt/${started}`) }, [started])

  const start = () => run(async () => {
    const attempt = await api('POST', `/quizzes/${id}/start`)
    router.replace(`/attempt/${attempt.id}`)
  })

  if (quizzes.data && !quiz) return <Screen title="Quiz"><Hint>This quiz is no longer available.</Hint></Screen>
  return (
    <Screen title={quiz?.title ?? ''} waitFor={quizzes}>
      {quiz && (
        <>
          <Body>{quiz.subject}</Body>
          <Body>{plural(quiz.questions, 'question')}, {plural(quiz.total, 'mark')} in all. You have {quiz.minutes} minutes.</Body>
          <Heading>Instructions</Heading>
          <Body>• The clock starts when you tap Start quiz, and it can't be paused.</Body>
          <Body>• You get one attempt.</Body>
          <Body>• Go back and forth between questions, and change any answer until you hand in.</Body>
          <Body>• Each answer is saved as you go. If the app closes, open the quiz again to carry on.</Body>
          <Body>• When the time is up, your answers are handed in for you.</Body>
          <Body>• Multiple-choice answers are marked at once, so you see your score when you hand in.</Body>
          {!quiz.practice && <Body>• You can check the correct answers after your teacher closes the exam.</Body>}
          <ErrorText>{error}</ErrorText>
          <Buttons>
            <Button title={busy ? 'Starting…' : 'Start quiz'} onPress={start} disabled={busy} />
            <Button quiet title="Not now" onPress={() => router.back()} disabled={busy} />
          </Buttons>
        </>
      )}
    </Screen>
  )
}
