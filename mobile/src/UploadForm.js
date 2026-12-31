import * as DocumentPicker from 'expo-document-picker'
import { File } from 'expo-file-system'
import { useState } from 'react'
import { Platform } from 'react-native'
import Button from './Button'
import { api } from './api'
import { useAction } from './hooks'
import { Buttons, Choices, ErrorText, Field, Heading, Hint } from './ui'

export const KINDS = [
  { value: 'notes', label: 'Lecture notes', heading: 'Lecture notes' },
  { value: 'syllabus', label: 'Syllabus', heading: 'Syllabus' },
  { value: 'question_paper', label: 'Question paper', heading: 'Previous question papers' },
]
const FILE_TYPES = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
const MODULES = [
  { value: null, label: 'Whole subject' },
  ...[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: `Module ${n}` })),
]

// With `replaces`, the file becomes a new version of that document.
export default function UploadForm({ subject, replaces, onDone, onCancel }) {
  const [kind, setKind] = useState(replaces?.kind ?? 'notes')
  const [module, setModule] = useState(replaces?.module ?? null)
  const [file, setFile] = useState(null)
  const [title, setTitle] = useState(replaces?.title ?? '')
  const [description, setDescription] = useState(replaces?.description ?? '')
  const { run, busy, error } = useAction()

  const choose = () => run(async () => {
    const picked = await DocumentPicker.getDocumentAsync({
      type: FILE_TYPES,
      copyToCacheDirectory: Platform.OS === 'ios', // Expo Go can't read the copy on Android
    })
    if (picked.canceled) return
    setFile(picked.assets[0])
    if (!title) setTitle(picked.assets[0].name.replace(/\.\w+$/, ''))
  })

  const submit = () => run(async () => {
    const form = new FormData()
    form.append('file', file.file ?? new File(file.uri)) // browsers give the file itself
    form.append('title', title)
    form.append('description', description)
    form.append('kind', kind)
    if (module) form.append('module', String(module))
    if (replaces) form.append('replaces_id', String(replaces.id))
    const { needs_approval: waits, pages_without_text: blank } = await api('POST', `/subjects/${subject.id}/documents`, { form })
    await onDone([
      waits ? 'Uploaded. Students will see it once the HOD approves it.' : 'Uploaded. Students can see it now.',
      blank.length > 0 && `These pages have no readable text, so the assistant can't use them: ${blank.join(', ')}.`,
    ].filter(Boolean).join(' '))
  })

  return (
    <>
      <Heading>{replaces ? `New version of ${replaces.title}` : `Upload to ${subject.name}`}</Heading>
      {!replaces && <Choices label="Type" options={KINDS} value={kind} onChange={setKind} />}
      <Choices label="Module" options={MODULES} value={module} onChange={setModule} />
      <Button quiet title={file ? 'Choose a different file' : 'Choose a PDF or Word file'} onPress={choose} disabled={busy} />
      {file && (
        <>
          <Hint>{file.name}</Hint>
          <Field label="Title" value={title} onChangeText={setTitle} maxLength={200} />
          <Field label="Description (optional)" value={description} onChangeText={setDescription} maxLength={1000} />
        </>
      )}
      <ErrorText>{error}</ErrorText>
      {busy && file && <Hint>Long files can take a minute.</Hint>}
      <Buttons>
        <Button title={busy && file ? 'Uploading…' : 'Submit'} onPress={submit} disabled={busy || !file || !title.trim()} />
        <Button quiet title="Cancel" onPress={onCancel} disabled={busy} />
      </Buttons>
    </>
  )
}
