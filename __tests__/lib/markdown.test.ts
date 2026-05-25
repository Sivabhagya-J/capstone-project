import { describe, it, expect } from 'vitest'
import { generateSlug, renderMarkdown } from '@/lib/markdown'

// ── generateSlug ─────────────────────────────────────────────────────────────

describe('generateSlug', () => {
  it('lowercases and hyphenates words', () => {
    expect(generateSlug('Hello World')).toBe('hello-world')
  })

  it('removes special characters', () => {
    expect(generateSlug('API Design: Guidelines & Tips!')).toBe('api-design-guidelines-tips')
  })

  it('collapses multiple spaces into single hyphen', () => {
    expect(generateSlug('hello   world')).toBe('hello-world')
  })

  it('removes leading and trailing hyphens', () => {
    expect(generateSlug('---hello---')).toBe('hello')
  })

  it('handles dots and version numbers', () => {
    expect(generateSlug('Node.js v20 Setup')).toBe('nodejs-v20-setup')
  })

  it('preserves existing hyphens', () => {
    expect(generateSlug('well-defined term')).toBe('well-defined-term')
  })

  it('truncates to 100 characters', () => {
    const long = 'word '.repeat(40)
    expect(generateSlug(long).length).toBeLessThanOrEqual(100)
  })

  it('returns empty string for whitespace-only input', () => {
    expect(generateSlug('   ')).toBe('')
  })

  it('handles numeric-only title', () => {
    expect(generateSlug('2024')).toBe('2024')
  })

  it('collapses consecutive hyphens created by special-char removal', () => {
    expect(generateSlug('a--b')).toBe('a-b')
  })
})

// ── renderMarkdown ────────────────────────────────────────────────────────────

describe('renderMarkdown', () => {
  it('renders h1 heading', () => {
    expect(renderMarkdown('# Title')).toContain('<h1>Title</h1>')
  })

  it('renders h2 heading', () => {
    expect(renderMarkdown('## Section')).toContain('<h2>Section</h2>')
  })

  it('renders h3 heading', () => {
    expect(renderMarkdown('### Subsection')).toContain('<h3>Subsection</h3>')
  })

  it('renders bold text', () => {
    expect(renderMarkdown('**bold**')).toContain('<strong>bold</strong>')
  })

  it('renders italic text', () => {
    expect(renderMarkdown('*italic*')).toContain('<em>italic</em>')
  })

  it('renders bold-italic text', () => {
    expect(renderMarkdown('***both***')).toContain('<strong><em>both</em></strong>')
  })

  it('renders inline code', () => {
    expect(renderMarkdown('Use `npm install`')).toContain('<code>npm install</code>')
  })

  it('renders fenced code block', () => {
    const result = renderMarkdown('```\nconst x = 1\n```')
    expect(result).toContain('<pre><code>')
    expect(result).toContain('const x = 1')
    expect(result).toContain('</code></pre>')
  })

  it('escapes HTML inside code block', () => {
    const result = renderMarkdown('```\n<script>alert(1)</script>\n```')
    expect(result).toContain('&lt;script&gt;')
    expect(result).not.toContain('<script>')
  })

  it('does not interpret markdown inside code block', () => {
    const result = renderMarkdown('```\n**not bold**\n```')
    expect(result).not.toContain('<strong>')
    expect(result).toContain('**not bold**')
  })

  it('renders unordered list with - prefix', () => {
    const result = renderMarkdown('- item one\n- item two')
    expect(result).toContain('<ul>')
    expect(result).toContain('<li>item one</li>')
    expect(result).toContain('<li>item two</li>')
    expect(result).toContain('</ul>')
  })

  it('renders unordered list with * prefix', () => {
    const result = renderMarkdown('* star item')
    expect(result).toContain('<ul>')
    expect(result).toContain('<li>star item</li>')
  })

  it('renders ordered list', () => {
    const result = renderMarkdown('1. first\n2. second')
    expect(result).toContain('<ol>')
    expect(result).toContain('<li>first</li>')
    expect(result).toContain('<li>second</li>')
    expect(result).toContain('</ol>')
  })

  it('closes list when a non-list line follows', () => {
    const result = renderMarkdown('- item\nParagraph')
    expect(result).toContain('</ul>')
    expect(result).toContain('<p>Paragraph</p>')
  })

  it('renders blockquote', () => {
    expect(renderMarkdown('> A quote')).toContain('<blockquote>A quote</blockquote>')
  })

  it('renders three-dash horizontal rule', () => {
    expect(renderMarkdown('---')).toContain('<hr>')
  })

  it('renders longer horizontal rule', () => {
    expect(renderMarkdown('------')).toContain('<hr>')
  })

  it('renders empty line as spacer paragraph', () => {
    expect(renderMarkdown('')).toContain('<p class="spacer">&nbsp;</p>')
  })

  it('renders https hyperlinks', () => {
    const result = renderMarkdown('[click here](https://example.com)')
    expect(result).toContain('<a href="https://example.com">click here</a>')
  })

  it('renders http hyperlinks', () => {
    const result = renderMarkdown('[docs](http://example.com/page)')
    expect(result).toContain('<a href="http://example.com/page">docs</a>')
  })

  it('renders relative links starting with /', () => {
    const result = renderMarkdown('[home](/articles)')
    expect(result).toContain('<a href="/articles">home</a>')
  })

  it('renders anchor links starting with #', () => {
    const result = renderMarkdown('[section](#section-1)')
    expect(result).toContain('<a href="#section-1">section</a>')
  })

  it('strips javascript: links to prevent XSS', () => {
    const result = renderMarkdown('[xss](javascript:alert(1))')
    expect(result).not.toContain('<a href="javascript:')
    expect(result).not.toContain('<a ')
    expect(result).toContain('xss')
  })

  it('strips data: links to prevent XSS', () => {
    const result = renderMarkdown('[xss](data:text/html,<script>alert(1)</script>)')
    expect(result).not.toContain('<a href="data:')
  })

  it('escapes double quotes in href to prevent attribute injection', () => {
    const result = renderMarkdown('[x](https://example.com/"onmouseover="alert(1))')
    expect(result).not.toContain('"onmouseover=')
    expect(result).toContain('&quot;')
  })

  it('renders plain paragraph', () => {
    expect(renderMarkdown('Just a sentence.')).toContain('<p>Just a sentence.</p>')
  })

  it('escapes HTML entities in plain text', () => {
    const result = renderMarkdown('<script>xss</script>')
    expect(result).not.toContain('<script>')
    expect(result).toContain('&lt;script&gt;')
  })

  it('escapes ampersands', () => {
    expect(renderMarkdown('Tom & Jerry')).toContain('Tom &amp; Jerry')
  })

  it('escapes greater-than sign', () => {
    expect(renderMarkdown('a > b')).toContain('a &gt; b')
  })

  it('closes unclosed code block at end of input', () => {
    const result = renderMarkdown('```\ncode without fence')
    expect(result).toContain('</code></pre>')
  })

  it('closes open list at end of input', () => {
    const result = renderMarkdown('- only item')
    expect(result).toContain('</ul>')
  })

  it('closes open ordered list at end of input', () => {
    const result = renderMarkdown('1. only item')
    expect(result).toContain('</ol>')
  })

  it('closes list before opening code block', () => {
    const result = renderMarkdown('- item\n```\ncode\n```')
    const listClose = result.indexOf('</ul>')
    const codeOpen = result.indexOf('<pre>')
    expect(listClose).toBeGreaterThan(-1)
    expect(listClose).toBeLessThan(codeOpen)
  })

  it('wraps inline code content in code tags', () => {
    const result = renderMarkdown('`hello world`')
    expect(result).toContain('<code>hello world</code>')
  })
})
