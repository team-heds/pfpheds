import { describe, expect, it } from 'vitest'
import { filterInstitutions, getAvailableCantons } from '@/service/institutionFiltersService'
import {
  institutionRoute,
  institutionStatusLabel,
  toExternalListItem,
  withExternalInstitutions,
} from '@/service/externalInstitutions'
import { validateOfferForm } from '@/views/jobmatching/jobmatchingForm'

const partners = [
  { InstitutionId: 'p1', Name: 'Hôpital du Valais', Locality: 'Sion', Canton: 'VS' },
  { InstitutionId: 'p2', Name: 'Clinique lémanique', Locality: 'Lausanne', Canton: 'VD' },
]
const externals = [{ id: '7f3c0000-0000-4000-8000-000000000001', name: 'Cabinet du Rhône', locality: 'Martigny', canton: 'VS', website: null }]
const places = [{ InstitutionId: 'p1', MSQ: true, PFP2: 2 }]

describe('fiches non partenaires dans la liste des institutions', () => {
  it('met une fiche au format des institutions, marquée comme non partenaire', () => {
    expect(toExternalListItem(externals[0])).toMatchObject({
      InstitutionId: externals[0].id,
      Name: 'Cabinet du Rhône',
      Locality: 'Martigny',
      Canton: 'VS',
      URL: '',
      external: true,
    })
  })

  it('montre toutes les institutions, les partenaires ou les fiches selon le statut', () => {
    expect(withExternalInstitutions(partners, externals).map((item) => item.Name)).toEqual(['Hôpital du Valais', 'Clinique lémanique', 'Cabinet du Rhône'])
    expect(withExternalInstitutions(partners, externals, 'partenaire').every((item) => !item.external)).toBe(true)
    expect(withExternalInstitutions(partners, externals, 'non-partenaire').map((item) => item.Name)).toEqual(['Cabinet du Rhône'])
    expect(institutionStatusLabel('non-partenaire')).toBe('Non partenaires')
  })

  it('applique la recherche et le canton, mais jamais les filtres de stage', () => {
    const all = withExternalInstitutions(partners, externals)
    const search = filterInstitutions({ institutions: all, places, filters: {}, searchTerm: 'rhone' })
    expect(search.map((item) => item.Name)).toEqual(['Cabinet du Rhône'])
    const valais = filterInstitutions({ institutions: all, places, filters: { cantons: ['VS'] } })
    expect(valais.map((item) => item.Name)).toEqual(['Hôpital du Valais', 'Cabinet du Rhône'])
    const stages = filterInstitutions({ institutions: all, places, filters: { pfp: ['PFP2'] } })
    expect(stages.map((item) => item.Name)).toEqual(['Hôpital du Valais'])
    expect(getAvailableCantons(all)).toEqual(['VD', 'VS'])
  })

  it('ouvre la bonne page selon le statut', () => {
    expect(institutionRoute(partners[0])).toEqual({ name: 'InstitutionView', params: { id: 'p1' } })
    expect(institutionRoute(toExternalListItem(externals[0]))).toEqual({ name: 'ExternalInstitutionView', params: { id: externals[0].id } })
    expect(institutionRoute({})).toBeNull()
  })
})

describe('formulaire : fiche non partenaire choisie dans la liste', () => {
  const offer = {
    external_institution_id: externals[0].id,
    institution_name: 'Cabinet du Rhône',
    locality: 'Martigny',
    canton: 'VS',
    title: 'Physio 80 %',
    offer_type: 'emploi',
    domain: 'ambulatoire',
    deadline: '2027-01-20',
    contact_name: 'Kim Exemple',
    contact_email: 'kim@example.invalid',
    application_mode: 'email',
  }
  const options = { today: '2026-12-22', lastDeadline: '2027-12-22', partner: true }

  it('accepte une fiche choisie dans la liste', () => {
    expect(validateOfferForm(offer, options).institution).toBeUndefined()
  })

  it('demande un choix quand ni partenaire ni fiche ne sont choisis', () => {
    expect(validateOfferForm({ ...offer, external_institution_id: null }, options).institution).toBeTruthy()
  })
})
