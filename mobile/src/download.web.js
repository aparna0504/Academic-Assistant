import { fileSource } from './api'

export async function download(document) {
  const { uri, headers } = fileSource(`/documents/${document.id}/file`)
  const response = await fetch(uri, { headers })
  if (!response.ok) throw new Error("The file couldn't be downloaded.")
  const link = window.document.createElement('a')
  link.href = URL.createObjectURL(await response.blob())
  link.download = `${document.title}.pdf`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
