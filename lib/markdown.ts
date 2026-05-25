export function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100)
}

export function renderMarkdown(content: string): string {
  const lines = content.split('\n')
  const out: string[] = []
  let inCode = false
  let inList = false
  let listTag: 'ul' | 'ol' = 'ul'

  function closePendingList() {
    if (inList) { out.push(`</${listTag}>`); inList = false }
  }

  for (const raw of lines) {
    if (raw.trimStart().startsWith('```')) {
      if (inCode) {
        out.push('</code></pre>')
        inCode = false
      } else {
        closePendingList()
        out.push('<pre><code>')
        inCode = true
      }
      continue
    }

    if (inCode) { out.push(esc(raw)); continue }

    const isUl = /^[-*] /.test(raw)
    const isOl = /^\d+\. /.test(raw)
    if (inList && !isUl && !isOl) closePendingList()

    const h3 = raw.match(/^### (.+)/); if (h3) { out.push(`<h3>${inl(h3[1])}</h3>`); continue }
    const h2 = raw.match(/^## (.+)/);  if (h2) { out.push(`<h2>${inl(h2[1])}</h2>`); continue }
    const h1 = raw.match(/^# (.+)/);   if (h1) { out.push(`<h1>${inl(h1[1])}</h1>`); continue }
    if (/^-{3,}$/.test(raw)) { out.push('<hr>'); continue }
    const bq = raw.match(/^> (.+)/); if (bq) { out.push(`<blockquote>${inl(bq[1])}</blockquote>`); continue }

    if (isUl) {
      if (!inList) { out.push('<ul>'); inList = true; listTag = 'ul' }
      out.push(`<li>${inl(raw.replace(/^[-*] /, ''))}</li>`)
      continue
    }
    if (isOl) {
      if (!inList) { out.push('<ol>'); inList = true; listTag = 'ol' }
      out.push(`<li>${inl(raw.replace(/^\d+\. /, ''))}</li>`)
      continue
    }

    if (!raw.trim()) { out.push('<p class="spacer">&nbsp;</p>'); continue }
    out.push(`<p>${inl(raw)}</p>`)
  }

  if (inCode) out.push('</code></pre>')
  if (inList) out.push(`</${listTag}>`)
  return out.join('\n')
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function inl(s: string): string {
  let r = esc(s)
  r = r.replace(/`([^`]+)`/g, '<code>$1</code>')
  r = r.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>')
  r = r.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  r = r.replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
  r = r.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, text, href) => {
    const h = href.trim()
    // Allow only relative paths and safe absolute protocols; block javascript:, data:, vbscript:, etc.
    const safe = /^https?:\/\//i.test(h) || /^[/#]/.test(h)
    if (!safe) return text
    return `<a href="${h.replace(/"/g, '&quot;')}">${text}</a>`
  })
  return r
}
