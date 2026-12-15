import { describe, it, expect } from 'vitest'
import { isStudentVisibleVote } from '@/utils/profileStages'

describe('isStudentVisibleVote', () => {
  it('montre une attribution publiée', () => {
    expect(isStudentVisibleVote({ status: 'published' })).toBe(true)
  })
  it('cache une attribution du tirage pas encore publiée', () => {
    expect(isStudentVisibleVote({ status: 'assigned' })).toBe(false)
    expect(isStudentVisibleVote({ status: 'draft' })).toBe(false)
    expect(isStudentVisibleVote(null)).toBe(false)
  })
  it('garde un stage déjà évalué même sans publication', () => {
    expect(isStudentVisibleVote({ status: 'assigned', pfp_validee: true })).toBe(true)
    expect(isStudentVisibleVote({ status: 'draft', pfp_echec: 'true' })).toBe(true)
    expect(isStudentVisibleVote({ status: 'assigned', pfp_arret: true })).toBe(true)
  })
})
