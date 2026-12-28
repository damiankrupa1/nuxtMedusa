import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Guard for #136: text styles that repeated across templates are utilities in
// `app/assets/css/main.css` (`copy-lead`, `copy-note`, `link-underline`,
// `link-underline-muted`). A template that spells the class list out again
// brings the drift back (the notes had `leading-[1.5]` here and
// `leading-normal` there).

// Vitest runs from the project root; jsdom's import.meta.url isn't a file URL.
const appDirectory = `${resolve(process.cwd(), 'app')}/`

const templates = readdirSync(appDirectory, {
  recursive: true,
  encoding: 'utf8',
})
  .map((path) => path.replaceAll('\\', '/'))
  .filter((path) => path.endsWith('.vue'))

// The class lists each utility replaces, and the utility to use instead
const spelledOut: [string, string][] = [
  ['text-[13px] leading-[1.7] text-color-muted', 'copy-lead'],
  ['text-[11px] leading-[1.5] text-color-muted', 'copy-note'],
  [
    'text-color-ink underline underline-offset-2 hover:no-underline',
    'link-underline',
  ],
  [
    'text-color-muted underline underline-offset-2 hover:text-color-ink',
    'link-underline-muted',
  ],
]

describe('text recipe utilities', () => {
  it('finds the templates to check', () => {
    expect(templates.length).toBeGreaterThan(50)
  })

  it('are defined in main.css', () => {
    const css = readFileSync(`${appDirectory}assets/css/main.css`, 'utf8')

    spelledOut.forEach(([, utility]) => {
      expect(css).toContain(`@utility ${utility} {`)
    })
  })

  it('are used instead of their class lists', () => {
    const offenders = templates.flatMap((path) => {
      const source = readFileSync(`${appDirectory}${path}`, 'utf8')
      return spelledOut
        .filter(([classes]) => source.includes(classes))
        .map(([, utility]) => `${path}: use ${utility}`)
    })

    expect(offenders).toEqual([])
  })
})
