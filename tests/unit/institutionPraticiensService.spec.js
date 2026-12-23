import { describe, expect, it } from 'vitest'
import { getInstitutionPraticiens, isPraticienOfInstitution } from '@/service/institutionPraticiensService'

describe('isPraticienOfInstitution', () => {
  it.each([
    ['HVS - Hôpital du Valais - Site de Martigny', 'Martigny', 'Hôpital du Valais (HVS) - site de Martigny'],
    ['HVS - Hôpital du Valais - Clinique Saint-Amé', 'St-Maurice', 'Hôpital du Valais - St-Amé'],
    ['Clinique Romande de Réadaptation (SUVA)', 'Sion', 'Clinique romande de réadaptation (CRR) - SUVA'],
    ['PhysioZentrum', 'Bienne', 'PhysioZentrum - Bienne']
  ])('reconnaît %s (%s)', (institution, localite, officialName) => {
    expect(isPraticienOfInstitution({ institution, localite }, officialName)).toBe(true)
  })

  it.each([
    ['HVS - Hôpital du Valais - Site de Martigny', 'Martigny', 'Hôpital du Valais (HVS) - site de Sion'],
    ['Medsport-Thérapie SA', 'Sion', 'Medsport - Sierre'],
    ['PhysioZentrum', 'Bienne', 'PhysioZentrum Bern'],
    ['', 'Sion', 'FC Sion'],
    ['FC Sion', 'Sion', null]
  ])('ne confond pas %s (%s) avec %s', (institution, localite, officialName) => {
    expect(isPraticienOfInstitution({ institution, localite }, officialName)).toBe(false)
  })
})

describe('getInstitutionPraticiens', () => {
  const places = [
    { PlaceId: 'a', InstitutionId: 'sion', InstitutionName: 'Hôpital de Sion', praticiensFormateurs: ['2'] },
    { PlaceId: 'b', InstitutionId: 'sion', InstitutionName: 'Hôpital de Sion', praticiensFormateurs: ['1'] },
    { PlaceId: 'c', InstitutionId: 'chuv', InstitutionName: 'CHUV', praticiensFormateurs: ['4'] },
    { PlaceId: 'd', InstitutionId: null, InstitutionName: null, praticiensFormateurs: null }
  ]
  const praticiens = [
    { id: 1 }, { id: 2 }, { id: 3, institution: 'Hôpital de Sion' }, { id: 4, institution: 'CHUV' }
  ]
  const idsFor = (index) => getInstitutionPraticiens({ place: places[index], places, praticiens }).map(p => p.id)

  it("propose ceux de la place d'abord, puis ceux de l'institution, et aucun autre", () => {
    expect(idsFor(0)).toEqual([2, 1, 3])
    expect(idsFor(2)).toEqual([4])
  })

  it('ne propose personne sans institution ni place connue', () => {
    expect(idsFor(3)).toEqual([])
    expect(getInstitutionPraticiens()).toEqual([])
  })
})
