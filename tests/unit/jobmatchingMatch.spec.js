import { describe, expect, it } from 'vitest'
import { toOfferCard } from '@/views/jobmatching/jobmatchingCatalog'
import { buildMatchQueue, countCriteria, offerLanguages, scoreOffer } from '@/views/jobmatching/jobmatchingMatch'

const TODAY = '2027-01-10'
const row = (overrides) => ({
  id: 'o',
  institution_name: 'Clinique',
  is_partner: true,
  title: 'Physio',
  offer_type: 'emploi',
  domain: 'musculo',
  canton: 'VS',
  locality: 'Sion',
  deadline: '2027-03-01',
  application_mode: 'plateforme',
  ...overrides,
})
const card = (overrides) => toOfferCard(row(overrides), TODAY)

describe('jobmatching : matching', () => {
  it('reads the language of the institution, else the languages of the canton', () => {
    expect(offerLanguages(card({ language: 'DE' }))).toEqual(['de'])
    expect(offerLanguages(card({ canton: 'GE' }))).toEqual(['fr'])
    expect(offerLanguages(card({ canton: 'VS' }))).toEqual(['fr', 'de'])
    expect(offerLanguages(card({ canton: 'ZH' }))).toEqual(['de'])
  })

  it('scores the criteria the student chose and explains why', () => {
    const preferences = { cantons: ['VS'], domains: ['musculo'], languages: ['fr'], offerTypes: ['emploi'] }
    const { score, reasons } = scoreOffer(card({}), preferences, TODAY)
    expect(score).toBe(105)
    expect(reasons).toEqual(['Dans ton canton', 'Ton domaine', 'Dans ta langue'])
    expect(scoreOffer(card({ canton: 'ZH', domain: 'pediatrie' }), preferences, TODAY).score).toBe(15)
  })

  it('an empty criterion weighs neither for nor against', () => {
    expect(scoreOffer(card({}), {}, TODAY).score).toBe(0)
  })

  it('puts the closest offers to the profile first, then the nearest deadline', () => {
    const offers = [
      card({ id: 'far', canton: 'ZH', deadline: '2027-01-15' }),
      card({ id: 'late', deadline: '2027-06-01' }),
      card({ id: 'soon', deadline: '2027-02-20' }),
    ]
    const queue = buildMatchQueue(offers, { preferences: { cantons: ['VS'] }, today: TODAY })
    expect(queue.map((offer) => offer.id)).toEqual(['soon', 'late', 'far'])
  })

  it('never shows liked, dismissed, applied or closed offers again', () => {
    const offers = ['a', 'b', 'c', 'd', 'e'].map((id) => card({ id }))
    offers.push(card({ id: 'closed', deadline: '2027-01-09' }))
    const queue = buildMatchQueue(offers, {
      favorites: new Set(['a']),
      dismissed: new Set(['b']),
      applied: new Set(['c']),
      today: TODAY,
    })
    expect(queue.map((offer) => offer.id)).toEqual(['d', 'e'])
  })

  it('counts the chosen criteria', () => {
    expect(countCriteria({ cantons: ['VS', 'VD'], domains: ['musculo'] })).toBe(3)
    expect(countCriteria()).toBe(0)
  })
})
