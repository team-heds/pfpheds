import { describe, expect, it } from 'vitest'
import { noContactMessage } from '@/utils/noContactNotice'
import { buildProgressionProfileStages } from '@/utils/profileStages'

const at = (day, hour = 10) => new Date(2026, 11, day, hour)

describe('note « ne pas contacter l’institution »', () => {
  it('s’affiche dès l’attribution, avec la date de fin', () => {
    const text = noContactMessage(at(15).toISOString(), at(15, 11))
    expect(text).toBe('Ne pas contacter l’institution jusqu’au 29 décembre 2026 inclus.')
  })

  it('reste jusqu’à la fin du quatorzième jour, puis disparaît', () => {
    const assignedAt = at(15).toISOString()
    expect(noContactMessage(assignedAt, at(29, 23))).not.toBe('')
    expect(noContactMessage(assignedAt, at(30, 0))).toBe('')
  })

  it('n’affiche rien sans date valable', () => {
    expect(noContactMessage(null)).toBe('')
    expect(noContactMessage('inconnue')).toBe('')
  })

  it('transmet la date d’attribution aux cartes de l’app mobile', () => {
    const [stage] = buildProgressionProfileStages({
      studentResultVotes: [{ id: 'a', pfp_type: 'PFP1A', year: '2027', status: 'published', assigned_at: '2026-12-15T08:00:00Z' }]
    })
    expect(stage.assignedAt).toBe('2026-12-15T08:00:00Z')
    expect(stage.status).toBe('en_attente')
  })
})
