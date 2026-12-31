import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { fileSource } from './api'

// Phones open their share sheet, where the PDF can be saved or opened in another app.
export async function download(document) {
  const { uri, headers } = fileSource(`/documents/${document.id}/file`)
  const name = `${document.title.replace(/[^\p{L}\p{M}\p{N} _-]/gu, '_')}.pdf`
  const file = await File.downloadFileAsync(uri, new File(Paths.cache, name), { headers, idempotent: true })
  await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' })
}
