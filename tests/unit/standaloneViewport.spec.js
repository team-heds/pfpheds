import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { installStandaloneViewportFix, standaloneScreenHeight } from '@/mobile/shell/standaloneViewport'

const fakeWindow = ({ standalone = true, innerWidth = 375, innerHeight = 768, screen = { width: 375, height: 812 } } = {}) => ({
  navigator: { standalone },
  innerWidth,
  innerHeight,
  screen,
})

describe('hauteur de l’application installée sur iPhone', () => {
  it('prend la hauteur de l’écran quand iOS annonce une fenêtre trop courte', () => {
    expect(standaloneScreenHeight(fakeWindow())).toBe(812)
  })

  it('ne change rien quand la fenêtre a déjà la hauteur de l’écran', () => {
    expect(standaloneScreenHeight(fakeWindow({ innerHeight: 812 }))).toBeNull()
  })

  it('ne touche pas au navigateur ni à Android (pas d’application installée iOS)', () => {
    expect(standaloneScreenHeight(fakeWindow({ standalone: false }))).toBeNull()
    expect(standaloneScreenHeight({ ...fakeWindow(), navigator: {} })).toBeNull()
  })

  it('ne change rien quand la fenêtre est réellement plus petite (iPad côte à côte)', () => {
    expect(standaloneScreenHeight(fakeWindow({ innerHeight: 500, screen: { width: 1024, height: 1366 } }))).toBeNull()
  })

  it('donne la même hauteur au document et à la coque', () => {
    const app = readFileSync(path.resolve(__dirname, '../../src/App.vue'), 'utf8')
    const root = app.slice(app.indexOf(':global(html),'), app.indexOf('/* Conteneur des cercles */'))
    expect(root).toContain('height: var(--app-height, 100dvh);')
    expect(app.match(/height: var\(--app-height, 100dvh\);/g)).toHaveLength(3)
  })

  it('prend le petit côté de l’écran en paysage', () => {
    expect(standaloneScreenHeight(fakeWindow({ innerWidth: 812, innerHeight: 340 }))).toBe(375)
  })

  it('pose puis retire --app-height sur la racine du document', () => {
    const props = new Map()
    const listeners = new Map()
    const doc = {
      documentElement: { style: { setProperty: (k, v) => props.set(k, v), removeProperty: k => props.delete(k) } },
      addEventListener: (type, fn) => listeners.set(`doc:${type}`, fn),
      removeEventListener: type => listeners.delete(`doc:${type}`),
    }
    const win = {
      ...fakeWindow(),
      location: { search: '' },
      addEventListener: (type, fn) => listeners.set(type, fn),
      removeEventListener: type => listeners.delete(type),
    }
    const remove = installStandaloneViewportFix(win, doc)
    expect(props.get('--app-height')).toBe('812px')

    // iOS annonce la bonne hauteur une fois le document agrandi : la correction reste.
    win.innerHeight = 812
    listeners.get('resize')()
    expect(props.get('--app-height')).toBe('812px')

    // Rotation : la hauteur du portrait ne s'applique plus.
    win.innerWidth = 812
    win.innerHeight = 375
    listeners.get('resize')()
    expect(props.has('--app-height')).toBe(false)

    remove()
    expect(listeners.size).toBe(0)
  })
})
