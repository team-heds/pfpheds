import { describe, expect, it } from 'vitest'
import { DOMAINS, OFFERS, TOTAL_OFFERS, filterOffers } from '@/views/jobmatching/jobmatchingDemo'

describe('jobmatching : filtre des offres', () => {
  it('garde toutes les offres sans filtre', () => {
    expect(filterOffers(OFFERS)).toHaveLength(OFFERS.length)
  })

  it('filtre par domaine', () => {
    const result = filterOffers(OFFERS, { domain: 'Neuro-gériatrie' })
    expect(result.length).toBeGreaterThan(0)
    expect(result.every((offer) => offer.domain === 'Neuro-gériatrie')).toBe(true)
  })

  it('retire un type décoché et les non-partenaires décochés', () => {
    const result = filterOffers(OFFERS, { types: { Emploi: false }, statuses: { 'Non partenaire': false } })
    expect(result.every((offer) => offer.type !== 'Emploi' && offer.partner)).toBe(true)
  })

  it('compte le total à partir des domaines', () => {
    expect(TOTAL_OFFERS).toBe(DOMAINS.reduce((sum, d) => sum + d.count, 0))
  })
})
