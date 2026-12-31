// Builds Project_Report.pdf from parts/*.html.
// Usage: node build.mjs <report dir> <node_modules dir with puppeteer-core and pdf-lib> <python with pypdf>
import fs from 'fs'
import path from 'path'
import { execFileSync } from 'child_process'
import { createRequire } from 'module'

const [dir, modules, python] = process.argv.slice(2)
const require = createRequire(path.join(modules, 'x.js'))
const puppeteer = require('puppeteer-core')
const { PDFDocument } = require('pdf-lib')
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const parts = fs.readdirSync(path.join(dir, 'parts')).filter((f) => f.endsWith('.html')).sort()
const front = parts.filter((f) => f.startsWith('00'))
const body = parts.filter((f) => !f.startsWith('00'))
// <pre class="code" data-src="backend/app/x.py" data-lines="10-40"></pre> is filled with those lines of the project file.
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fillCode = (html) => html.replace(/<pre class="code" data-src="([^"]+)"(?: data-lines="(\d+)-(\d+)")?><\/pre>/g, (_, src, a, b) => {
  const lines = fs.readFileSync(path.join(dir, '..', src), 'utf8').replace(/\n$/, '').split('\n')
  const part = a ? lines.slice(Number(a) - 1, Number(b)) : lines
  return `<pre class="code">${esc(part.join('\n'))}</pre>`
})
const page = (files) => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="style.css">
<script src="mermaid.min.js"></script></head><body>${fillCode(files.map((f) => fs.readFileSync(path.join(dir, 'parts', f), 'utf8')).join('\n'))}</body></html>`
fs.writeFileSync(path.join(dir, '_front.html'), page(front))
fs.writeFileSync(path.join(dir, '_body.html'), page(body))

// Runs in the page: numbers headings, figures and tables, adds page markers, fills the contents lists.
function prepare(pages, keepMarkers) {
  let chapter = 0, h2 = 0, h3 = 0, fig = 0, tab = 0, n = 0
  const entries = [], figures = [], tables = []
  const mark = (el) => {
    const id = `QQM${n++}QQ`
    if (keepMarkers) { const s = document.createElement('span'); s.className = 'marker'; s.textContent = id; el.prepend(s) }
    return id
  }
  for (const el of document.querySelectorAll('h1, h2, h3, figure, table')) {
    if (el.closest('.toc') || el.closest('#toc')) continue
    if (el.tagName === 'H1') {
      if (el.classList.contains('chapter')) {
        chapter = Number(el.dataset.num); h2 = 0; h3 = 0; fig = 0; tab = 0
        el.innerHTML = `<span class="num">Chapter ${chapter}</span>${el.innerHTML}`
        entries.push({ level: 1, text: `Chapter ${chapter}: ${el.dataset.title || el.textContent.replace(/^Chapter \d+/, '')}`, id: mark(el) })
      } else if (!el.classList.contains('notoc')) {
        if (el.dataset.annex) { chapter = el.dataset.annex; h2 = 0; fig = 0; tab = 0 }
        entries.push({ level: 1, text: el.dataset.title || el.textContent, id: mark(el) })
      }
    } else if (el.tagName === 'H2') {
      if (el.classList.contains('nonum')) { entries.push({ level: 2, text: el.textContent, id: mark(el) }); continue }
      h2++; h3 = 0
      el.textContent = `${chapter}.${h2} ${el.textContent}`
      entries.push({ level: 2, text: el.textContent, id: mark(el) })
    } else if (el.tagName === 'H3') {
      if (el.classList.contains('nonum') || !chapter) continue
      h3++
      el.textContent = `${chapter}.${h2}.${h3} ${el.textContent}`
      entries.push({ level: 3, text: el.textContent, id: mark(el) })
    } else if (el.tagName === 'FIGURE') {
      const cap = el.querySelector('figcaption')
      if (!cap) continue
      fig++
      cap.textContent = `Figure ${chapter}.${fig}: ${cap.textContent}`
      figures.push({ text: cap.textContent, id: mark(el) })
    } else if (el.tagName === 'TABLE') {
      // A short table stays on one page, so its caption and header are never left alone at the bottom.
      if (el.classList.contains("keep")) el.style.breakInside = "avoid"
      const cap = el.querySelector('caption')
      if (!cap) continue
      tab++
      cap.textContent = `Table ${chapter}.${tab}: ${cap.textContent}`
      tables.push({ text: cap.textContent, id: mark(cap) })
    }
  }
  const list = (items, cls) => items.map((e) =>
    `<div class="row ${cls || 'l' + e.level}"><span class="t">${e.text}</span><span class="dots"></span><span class="p">${pages[e.id] ?? '00'}</span></div>`).join('')
  const put = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html }
  put('toc', list(entries))
  put('lof', list(figures, 'l2'))
  put('lot', list(tables, 'l2'))
}

async function render(browser, file, out, pages, numbered, keepMarkers) {
  const tab = await browser.newPage()
  await tab.goto('file://' + path.join(dir, file), { waitUntil: 'load' })
  await tab.evaluate(prepare, pages, keepMarkers)
  await tab.evaluate(async () => {
    if (!window.mermaid) return
    mermaid.initialize({ startOnLoad: false, theme: 'neutral', fontFamily: 'Times New Roman', securityLevel: 'loose',
      flowchart: { htmlLabels: true, useMaxWidth: true }, er: { useMaxWidth: true }, sequence: { useMaxWidth: true },
      gantt: { useMaxWidth: true, fontSize: 13, barHeight: 22, leftPadding: 170 }, themeVariables: { fontSize: '15px' } })
    await mermaid.run({ querySelector: '.mermaid' })
  })
  const failed = await tab.evaluate(() => [...document.querySelectorAll('pre.mermaid')].filter((m) => !m.querySelector('svg') || m.textContent.includes('Syntax error')).map((m) => m.closest('figure')?.querySelector('figcaption')?.textContent))
  if (failed.length) console.log('Diagram errors:', failed)
  await tab.pdf({
    path: out, format: 'A4', printBackground: true,
    margin: { top: '22mm', bottom: '22mm', left: '30mm', right: '20mm' },
    displayHeaderFooter: numbered, headerTemplate: '<span></span>',
    footerTemplate: '<div style="width:100%;text-align:center;font-family:Times New Roman;font-size:11pt"><span class="pageNumber"></span></div>',
  })
  await tab.close()
}

const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--allow-file-access-from-files'] })
const tmp = path.join(dir, '_pass1.pdf')
await render(browser, '_body.html', tmp, {}, true, true)
const pages = JSON.parse(execFileSync(python, ['-I', '-c', `
import json, re, sys
from pypdf import PdfReader
found = {}
for i, p in enumerate(PdfReader(sys.argv[1]).pages, 1):
    for m in re.findall(r"QQM\\d+QQ", (p.extract_text() or "").replace(" ", "")):
        found.setdefault(m, i)
print(json.dumps(found))`, tmp]).toString())
console.log('markers found:', Object.keys(pages).length)
await render(browser, '_body.html', path.join(dir, '_body.pdf'), pages, true, false)
await render(browser, '_front.html', path.join(dir, '_front.pdf'), {}, false, false)
await browser.close()

const out = await PDFDocument.create()
for (const f of ['_front.pdf', '_body.pdf']) {
  const src = await PDFDocument.load(fs.readFileSync(path.join(dir, f)))
  for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p)
}
out.setTitle('RAG-Based Intelligent Academic Assistant and Learning Analytics System for Colleges - Project Report')
fs.writeFileSync(path.join(dir, 'Project_Report.pdf'), await out.save())
for (const f of ['_pass1.pdf', '_front.pdf', '_body.pdf', '_front.html', '_body.html']) fs.rmSync(path.join(dir, f))
console.log('pages:', out.getPageCount())
