import { describe, expect, it } from 'vitest'
import { findExistingCampaignAssignment, isOtherPfp1Group } from '@/service/votationEligibilityService'

describe('isOtherPfp1Group', () => {
  const pfp1a = { pfp_type: 'PFP1A', is_priority: false }
  const pfp1b = { pfp_type: 'PFP1B', is_priority: false }

  it('signale la session de l autre groupe PFP1', () => {
    expect(isOtherPfp1Group(pfp1a, { pfp_cohort: 'PFP1B' })).toBe(true)
    expect(isOtherPfp1Group(pfp1b, { pfp_cohort: 'PFP1A' })).toBe(true)
  })

  it('laisse passer la session du bon groupe, casse et espaces compris', () => {
    expect(isOtherPfp1Group(pfp1a, { pfp_cohort: 'PFP1A' })).toBe(false)
    expect(isOtherPfp1Group({ pfp_type: 'pfp1b ' }, { pfp_cohort: ' PFP1B' })).toBe(false)
  })

  it('ne bloque pas sans cohorte connue ni pour les autres PFP', () => {
    expect(isOtherPfp1Group(pfp1a, {})).toBe(false)
    expect(isOtherPfp1Group(pfp1a, null)).toBe(false)
    expect(isOtherPfp1Group(pfp1a, { pfp_cohort: 'BA26' })).toBe(false)
    expect(isOtherPfp1Group({ pfp_type: 'PFP2' }, { pfp_cohort: 'PFP1A' })).toBe(false)
  })

  it('laisse passer une session prioritaire qui liste l etudiant', () => {
    const priority = { pfp_type: 'PFP1A', is_priority: true, priority_user_ids: ['student-1'] }
    expect(isOtherPfp1Group(priority, { pfp_cohort: 'PFP1B' }, 'student-1')).toBe(false)
    expect(isOtherPfp1Group(priority, { pfp_cohort: 'PFP1B' }, 'student-2')).toBe(true)
  })
})

const assignment = {
  id: 'assignment-1',
  user_id: 'student-1',
  pfp_type: 'PFP2',
  year: '2027',
  assigned_place_id: 'place-1'
}

describe('votationEligibilityService', () => {
  it('bloque une affectation de la meme campagne en annee civile', () => {
    expect(findExistingCampaignAssignment([assignment], {
      userId: 'student-1',
      pfpType: 'PFP2',
      year: '2027'
    })).toEqual(assignment)
  })

  it('reconnait le libelle d annee academique equivalent', () => {
    expect(findExistingCampaignAssignment([{ ...assignment, year: '2026-2027' }], {
      userId: 'student-1',
      pfpType: 'PFP2',
      year: '2027'
    })).toBeTruthy()
  })

  it('ne bloque pas une autre PFP, une autre annee ou une ligne sans place', () => {
    const rows = [
      { ...assignment, pfp_type: 'PFP3' },
      { ...assignment, year: '2028' },
      { ...assignment, assigned_place_id: null }
    ]
    expect(findExistingCampaignAssignment(rows, {
      userId: 'student-1',
      pfpType: 'PFP2',
      year: '2027'
    })).toBeNull()
  })
})
