import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// CLAUDE.md is the always-loaded index (#92): short paragraphs, one rule per
// bullet, detail in skills. This keeps it from growing back into a wall of text.

const MAX_WORDS = 120
const root = resolve(__dirname, '../../..')
const skillsDirectory = resolve(root, '.claude/skills')

const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length

// Paragraphs and list items (an item with its indented continuation lines and
// sub-bullets counted on their own), outside code fences and tables.
const readBlocks = (markdown: string) => {
  const blocks: string[] = []
  let current: string[] = []
  let inFence = false

  const flush = () => {
    if (current.length) {
      blocks.push(current.join(' '))
      current = []
    }
  }

  markdown.split('\n').forEach((line) => {
    if (line.trimStart().startsWith('```')) {
      flush()
      inFence = !inFence
      return
    }
    if (inFence || line.trimStart().startsWith('|') || line.startsWith('#')) {
      flush()
      return
    }
    if (line.trim() === '' || /^\s*-\s/.test(line)) flush()
    if (line.trim() !== '') current.push(line.trim())
  })
  flush()
  return blocks
}

describe('CLAUDE.md', () => {
  const markdown = readFileSync(resolve(root, 'CLAUDE.md'), 'utf8')

  it(`has no paragraph or list item over ${MAX_WORDS} words`, () => {
    const tooLong = readBlocks(markdown)
      .map((block) => ({ words: countWords(block), start: block.slice(0, 70) }))
      .filter((block) => block.words > MAX_WORDS)
    expect(tooLong).toEqual([])
  })

  it('points to skills that exist', () => {
    const tableRows = markdown
      .split('\n')
      .filter((line) => line.startsWith('|'))
    const named = tableRows.flatMap((row) => {
      const cells = row.split('|').map((cell) => cell.trim())
      return [...(cells[2] ?? '').matchAll(/`([a-z][a-z-]+)`/g)].map(
        (match) => match[1],
      )
    })

    expect(named.length).toBeGreaterThan(5)
    named.forEach((name) => {
      expect(existsSync(resolve(skillsDirectory, name, 'SKILL.md')), name).toBe(
        true,
      )
    })
  })
})

describe('skills', () => {
  const names = readdirSync(skillsDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)

  it.each(names)(
    '%s has a name matching its folder and a description',
    (name) => {
      const skill = readFileSync(
        resolve(skillsDirectory, name, 'SKILL.md'),
        'utf8',
      )
      const frontmatter = /^---\n([\s\S]*?)\n---/.exec(skill)?.[1] ?? ''

      expect(frontmatter).toMatch(new RegExp(`^name: ${name}$`, 'm'))
      expect(frontmatter).toMatch(/^description: \S.{40,}/m)
    },
  )
})
