// A subject's study material: reading it, and for staff uploading, approving and managing versions.
import { useState } from 'react'
import Button from './Button'
import UploadForm, { KINDS } from './UploadForm'
import { api } from './api'
import { useAction, useLoad } from './hooks'
import { useSession } from './session'
import { Body, Buttons, ErrorText, Heading, Hint, Panel, Row, confirm, plural } from './ui'

const view = (document) => `/document/${document.id}?page=1`
const detail = (d) => [
  d.description,
  plural(d.page_count, 'page'),
  d.version > 1 && `version ${d.version}`,
].filter(Boolean).join(' · ')

export default function Material({ subject }) {
  const { role } = useSession().user
  const documents = useLoad(`/subjects/${subject.id}/documents`)
  const [form, setForm] = useState(null) // { replaces } while uploading
  const [open, setOpen] = useState(null)
  const [message, setMessage] = useState('')
  const { run, busy, error } = useAction()
  const all = documents.data ?? []
  const waiting = all.filter((d) => d.status !== 'approved')
  const canEdit = subject.teaches || role === 'admin'

  const change = (method, path, data) => run(async () => {
    await api(method, path, data && { data })
    setOpen(null)
    await documents.reload()
  })
  const remove = (document) => confirm(
    `Delete ${document.title}${document.status === 'approved' ? ' and any other versions of it' : ''}?`,
    'Delete',
    () => change('DELETE', `/documents/${document.id}`),
  )
  function startUpload(replaces) {
    setMessage('')
    setOpen(null)
    setForm({ replaces })
  }
  function finishUpload(text) {
    setForm(null)
    setMessage(text)
    return documents.reload()
  }

  if (form) {
    return <UploadForm subject={subject} replaces={form.replaces} onDone={finishUpload} onCancel={() => setForm(null)} />
  }
  return (
    <>
      {subject.teaches && <Button title="Upload a document" onPress={() => startUpload()} />}
      {message !== '' && <Hint>{message}</Hint>}
      <ErrorText>{error ?? documents.error}</ErrorText>

      {waiting.length > 0 && <Heading>Not published</Heading>}
      {waiting.map((document) => (
        <Row
          key={document.id}
          icon="document-text-outline"
          title={document.title}
          detail={[document.status === 'pending' ? 'Waiting for approval' : 'Rejected', moduleName(document), detail(document)].filter(Boolean).join(' · ')}
          to={view(document)}
        >
          {document.status === 'pending' && ['hod', 'admin'].includes(role) && (
            <>
              <Button title="Approve" onPress={() => change('PUT', `/documents/${document.id}/decision`, { approve: true })} disabled={busy} />
              <Button quiet title="Reject" onPress={() => change('PUT', `/documents/${document.id}/decision`, { approve: false })} disabled={busy} />
            </>
          )}
          {canEdit && !['hod', 'admin'].includes(role) && <Button quiet title="Delete" onPress={() => remove(document)} disabled={busy} />}
        </Row>
      ))}

      {documents.data && all.length === 0 && <Hint>Nothing has been added to this subject yet.</Hint>}
      {sections(all.filter((d) => d.status === 'approved')).map(({ heading, rows }) => (
        <Section key={heading} heading={heading}>
          {rows.map((document) => (
            <Published
              key={document.id}
              document={document}
              open={open === document.id}
              onEdit={canEdit ? () => setOpen(open === document.id ? null : document.id) : undefined}
              onReplace={subject.teaches ? () => startUpload(document) : undefined}
              onRestore={subject.teaches ? (old) => change('PUT', `/documents/${old.id}/restore`) : undefined}
              onDelete={() => remove(document)}
              busy={busy}
            />
          ))}
        </Section>
      ))}
    </>
  )
}

const moduleName = (document) => document.module && `Module ${document.module}`

// Lecture notes are split by module. The backend has already sorted them.
function sections(documents) {
  const found = new Map()
  for (const { value, heading } of KINDS) {
    for (const document of documents.filter((d) => d.kind === value)) {
      const name = [heading, moduleName(document)].filter(Boolean).join(', ')
      found.set(name, [...(found.get(name) ?? []), document])
    }
  }
  return [...found].map(([heading, rows]) => ({ heading, rows }))
}

const Section = ({ heading, children }) => (
  <>
    <Heading>{heading}</Heading>
    {children}
  </>
)

function Published({ document, open, onEdit, onReplace, onRestore, onDelete, busy }) {
  return (
    <>
      <Row icon="document-text-outline" title={document.title} detail={detail(document)} to={view(document)}>
        {onEdit && <Button quiet title={open ? 'Close' : 'Manage'} onPress={onEdit} />}
      </Row>
      {open && (
        <Panel>
          <Buttons>
            {onReplace && <Button quiet title="Upload a new version" onPress={onReplace} disabled={busy} />}
            <Button quiet title="Delete" onPress={onDelete} disabled={busy} />
          </Buttons>
          <Versions document={document} onRestore={onRestore} busy={busy} />
        </Panel>
      )}
    </>
  )
}

function Versions({ document, onRestore, busy }) {
  const { data: versions = [], error } = useLoad(`/documents/${document.id}/versions`)
  return (
    <>
      <ErrorText>{error}</ErrorText>
      {versions.length > 0 && <Body>Other versions</Body>}
      {versions.map((old) => (
        <Row
          key={old.id}
          title={`Version ${old.version}: ${old.title}`}
          detail={`${plural(old.page_count, 'page')} · ${new Date(old.uploaded_at).toLocaleDateString()}`}
          to={view(old)}
        >
          {onRestore && <Button quiet title="Restore" onPress={() => onRestore(old)} disabled={busy} />}
        </Row>
      ))}
    </>
  )
}
