import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import pages from '@/router/routes/pages.js'

const root = path.resolve(__dirname, '../../src')
const source = (file) => readFileSync(path.join(root, file), 'utf8')
const capsules = readdirSync(path.join(root, 'views/capsulesInsuffiance')).filter((file) => file.endsWith('.vue'))

describe('défauts mobiles restants', () => {
  it('renvoie l\'ancienne page des places vers les institutions', () => {
    expect(pages.find((route) => route.path === '/place')?.redirect).toBe('/institution')
  })

  it('réserve la place de l\'étiquette de catégorie sous « restantes »', () => {
    const card = source('components/gamification/ChallengeCard.vue')
    expect(card).toContain('padding: 1.5rem 1.5rem 2.75rem;')
    expect(card).toContain('padding: 1rem 1rem 2.5rem;')
  })

  it.each(capsules)('%s annonce un contenu de démonstration sans le mot « fake »', (file) => {
    const view = source(`views/capsulesInsuffiance/${file}`)
    expect(view).toContain('<CapsulesDemoNotice />')
    expect(view).not.toMatch(/\bfake\b/i)
  })

  it('dit clairement que le contenu n\'est pas validé', () => {
    expect(source('components/capsulesInsuffiance/CapsulesDemoNotice.vue')).toContain('n’ont pas été validés')
    expect(source('components/capsulesInsuffiance/CapsulesInsuffisanceRenaleTableDesMatieres.vue')).not.toMatch(/\bfake\b/i)
  })
})
