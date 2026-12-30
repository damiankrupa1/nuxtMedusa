import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Guard for #136: the keyboard focus style is the `focus-ring` utility in
// `app/assets/css/main.css`, so a template doesn't spell the outline out (the
// copies had started to drift, with and without the offset).

// Vitest runs from the project root; jsdom's import.meta.url isn't a file URL.
const appDirectory = `${resolve(process.cwd(), 'app')}/`

// Templates that still name an outline on purpose. `AppButtonPrimary` wraps a
// UButton whose theme already sets `focus-visible:outline-2` and
// `focus-visible:outline-offset-2`; it only replaces the theme's outline
// color, and tailwind-merge can drop the theme's class only when it sees
// another `focus-visible:outline-*` color class, which `focus-ring` isn't.
const ALLOWED = ['components/app/button-primary.vue']

const templates = readdirSync(appDirectory, {
  recursive: true,
  encoding: 'utf8',
})
  .map((path) => path.replaceAll('\\', '/'))
  .filter((path) => path.endsWith('.vue') && !ALLOWED.includes(path))

describe('focus ring', () => {
  it('finds the templates to check', () => {
    expect(templates.length).toBeGreaterThan(50)
  })

  it('is defined once, in main.css, in an ink and a paper variant', () => {
    const css = readFileSync(`${appDirectory}assets/css/main.css`, 'utf8')

    expect(css).toMatch(/@utility focus-ring \{/)
    expect(css).toMatch(/@utility focus-ring-paper \{/)
  })

  // Nuxt UI's inputs carry `focus:outline-none` (`--tw-outline-style: none`);
  // without a solid style and a specificity above its own the ring is drawn
  // with style none, i.e. not at all (the newsletter and search inputs, seen in
  // Chromium). The cascade itself is checked in `accessibility/focus.spec.ts`.
  it('forces a solid outline that beats focus:outline-none', () => {
    const css = readFileSync(`${appDirectory}assets/css/main.css`, 'utf8')

    ;['focus-ring', 'focus-ring-paper'].forEach((name) => {
      const block = css.match(
        new RegExp(`@utility ${name} \\{[^}]*\\}[^}]*\\}`),
      )
      expect(block?.[0], name).toContain('&:focus-visible:focus-visible')
      expect(block?.[0], name).toContain('outline-solid')
    })
  })

  it('has no template that spells out the outline (use focus-ring)', () => {
    const offenders = templates.filter((path) =>
      /focus-visible:outline-/.test(
        readFileSync(`${appDirectory}${path}`, 'utf8'),
      ),
    )

    expect(offenders).toEqual([])
  })
})
