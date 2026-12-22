import { describe, expect, it } from 'vitest'
import { countByDomain, daysUntil, maxDeadline, toOfferCard } from '@/views/jobmatching/jobmatchingCatalog'
import { validateOfferForm } from '@/views/jobmatching/jobmatchingForm'

const ROW = {
  id: 'o1',
  institution_name: 'Clinique des Tests',
  is_partner: true,
  title: 'Physiothérapeute 80 %',
  offer_type: 'job_ete',
  domain: 'neuro_geriatrie',
  canton: 'VS',
  locality: 'Sion',
  workload: '80 %',
  duration: '2 mois',
  deadline: '2027-01-03',
  application_mode: 'plateforme',
}

describe('jobmatching : offres réelles', () => {
  it('transforme une offre publiée en carte de la homepage', () => {
    const card = toOfferCard(ROW, '2026-12-30')
    expect(card).toMatchObject({
      id: 'o1',
      institution: 'Clinique des Tests',
      domain: 'Neuro-gériatrie',
      type: 'Job d’été',
      partner: true,
      rate: '2 mois · 80 %',
      place: 'Sion (VS)',
      daysLeft: 4,
      closingSoon: true,
    })
  })

  it('compte les offres par domaine', () => {
    const cards = [toOfferCard(ROW, '2026-12-01'), toOfferCard({ ...ROW, id: 'o2', domain: 'musculo' }, '2026-12-01')]
    const counts = Object.fromEntries(countByDomain(cards).map((domain) => [domain.key, domain.count]))
    expect(counts).toMatchObject({ neuro_geriatrie: 1, musculo: 1, pediatrie: 0 })
  })

  it('compte les jours restants et la limite des douze mois', () => {
    expect(daysUntil('2027-03-01', '2027-02-27')).toBe(2)
    expect(maxDeadline('2026-12-21')).toBe('2027-12-21')
  })
})

describe('jobmatching : formulaire des institutions', () => {
  const valid = {
    institution_id: 'inst-1',
    institution_name: 'Clinique des Tests',
    locality: 'Sion',
    canton: 'VS',
    title: 'Physiothérapeute',
    offer_type: 'emploi',
    domain: 'musculo',
    deadline: '2027-02-01',
    application_mode: 'plateforme',
    contact_name: 'Alex Exemple',
    contact_email: 'alex@example.ch',
  }
  const options = { today: '2026-12-21', lastDeadline: '2027-12-21', partner: true }

  it('accepte une offre complète', () => {
    expect(validateOfferForm(valid, options)).toEqual({})
  })

  it('demande une institution de la liste pour un partenaire', () => {
    expect(validateOfferForm({ ...valid, institution_id: null }, options)).toHaveProperty('institution')
  })

  it('refuse une date limite passée ou à plus de douze mois', () => {
    expect(validateOfferForm({ ...valid, deadline: '2026-12-20' }, options)).toHaveProperty('deadline')
    expect(validateOfferForm({ ...valid, deadline: '2028-01-05' }, options)).toHaveProperty('deadline')
  })

  it('exige une adresse https quand on postule sur le site de l’institution', () => {
    expect(validateOfferForm({ ...valid, application_mode: 'lien', apply_url: 'http://x.ch' }, options)).toHaveProperty('apply_url')
    expect(validateOfferForm({ ...valid, application_mode: 'lien', apply_url: 'https://x.ch/annonce' }, options)).toEqual({})
  })

  it('demande le nom quand l’institution n’est pas partenaire', () => {
    const errors = validateOfferForm({ ...valid, institution_id: null, institution_name: ' ' }, { ...options, partner: false })
    expect(errors).toHaveProperty('institution_name')
    expect(errors).not.toHaveProperty('institution')
  })
})
