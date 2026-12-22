import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { canAccessJobmatching, isJobmatchingOpen } from '@/config/jobmatchingAccess'
import { canSeeJobmatching, isSoinsInfirmiersProfile } from '@/utils/jobmatchingAudience'
import {
  activeApplicationsCount,
  favoriteLine,
  openFavorites,
  summaryDetail,
} from '@/views/jobmatching/jobmatchingProfileSummary'

describe('entrées du jobmatching dans la plateforme (ouvert)', () => {
  beforeEach(() => vi.stubEnv('VITE_JOBMATCHING_OPEN', 'true'))
  afterEach(() => vi.unstubAllEnvs())

  it('les montre aux étudiants physio et à l’administration', () => {
    expect(canSeeJobmatching({ role: 'EtudiantPhysio' })).toBe(true)
    expect(canSeeJobmatching({ role: 'student', primary_track_id: 'PHY' })).toBe(true)
    expect(canSeeJobmatching({ role: 'admin' })).toBe(true)
    expect(canSeeJobmatching({ role: 'EnseignantSoins', permissions: ['admin'] })).toBe(true)
  })

  it('les cache aux soins infirmiers, aux enseignants et aux comptes inactifs', () => {
    expect(canSeeJobmatching({ role: 'EnseignantSoins' })).toBe(false)
    expect(canSeeJobmatching({ role: 'student', primary_track_id: 'SI' })).toBe(false)
    expect(canSeeJobmatching({ role: 'EtudiantSoins' })).toBe(false)
    expect(canSeeJobmatching({ role: 'EnseignantPhysio' })).toBe(false)
    expect(canSeeJobmatching({ role: 'EtudiantPhysio', is_active: false })).toBe(false)
    expect(canSeeJobmatching(null)).toBe(false)
  })

  it('ne montre rien de nouveau aux profils academic.restricted, même admins', () => {
    expect(canSeeJobmatching({ role: 'admin', permissions: ['academic.restricted'] })).toBe(false)
    expect(canSeeJobmatching({ role: 'EtudiantPhysio', permissions: '["academic.restricted"]' })).toBe(false)
  })

  it('lit la filière dans primary_track_id avant le rôle', () => {
    expect(isSoinsInfirmiersProfile({ role: 'EtudiantSoins', primary_track_id: 'PHY' })).toBe(false)
    expect(isSoinsInfirmiersProfile({ role: 'student', primary_track_id: 'si' })).toBe(true)
  })
})

describe('aperçu des favoris sur le profil', () => {
  const rows = [
    { offer_id: 'b', title: 'Remplacement', institution_name: 'Cabinet B', locality: 'Sion', canton: 'VS', deadline: '2027-02-10', offer_open: true },
    { offer_id: 'a', title: 'Physio 80 %', institution_name: 'Hôpital A', locality: 'Martigny', canton: 'VS', deadline: '2027-01-05', offer_open: true },
    { offer_id: 'c', title: 'Fermée', institution_name: 'C', deadline: '2026-11-01', offer_open: false },
  ]

  it('garde les favoris ouverts, la date limite la plus proche d’abord', () => {
    expect(openFavorites(rows).map((row) => row.offer_id)).toEqual(['a', 'b'])
    expect(openFavorites()).toEqual([])
  })

  it('compte les candidatures sans celles retirées', () => {
    expect(activeApplicationsCount([{ status: 'envoyee' }, { status: 'retiree' }, { status: 'entretien' }])).toBe(2)
  })

  it('prépare une ligne avec lieu, date limite et lien vers l’offre', () => {
    const line = favoriteLine(rows[1], '2027-01-01')
    expect(line).toMatchObject({ id: 'a', place: 'Martigny (VS)', soon: true, link: { path: '/jobmatching', query: { offre: 'a' } } })
    expect(line.deadline).toMatch(/^Jusqu’au 5/)
    expect(favoriteLine(rows[1], '2027-01-05').deadline).toBe('Dernier jour')
    expect(favoriteLine(rows[0], '2027-01-01').soon).toBe(false)
  })

  it('résume pour le lien mobile, avec un texte utile quand il n’y a rien', () => {
    expect(summaryDetail({ favorites: 0, applications: 0 })).toBe('Offres d’emploi, matching et favoris')
    expect(summaryDetail({ favorites: 2, applications: 1 })).toBe('2 favoris ouverts · 1 candidature')
    expect(summaryDetail({ favorites: 1 })).toBe('1 favori ouvert')
  })
})

describe('ouverture du jobmatching', () => {
  const visitor = null
  const student = { role: 'EtudiantPhysio', is_active: true }
  const admin = { role: 'admin', is_active: true }
  const closed = {}
  const open = { VITE_JOBMATCHING_OPEN: 'true' }

  it('est fermé par défaut et ne s’ouvre qu’avec « true »', () => {
    expect(isJobmatchingOpen({})).toBe(false)
    expect(isJobmatchingOpen({ VITE_JOBMATCHING_OPEN: 'false' })).toBe(false)
    expect(isJobmatchingOpen({ VITE_JOBMATCHING_OPEN: ' TRUE ' })).toBe(true)
  })

  it('fermé : seule l’administration accède aux pages', () => {
    expect(canAccessJobmatching(visitor, closed)).toBe(false)
    expect(canAccessJobmatching(student, closed)).toBe(false)
    expect(canAccessJobmatching(admin, closed)).toBe(true)
  })

  it('ouvert : tout le monde accède aux pages', () => {
    expect(canAccessJobmatching(visitor, open)).toBe(true)
    expect(canAccessJobmatching(student, open)).toBe(true)
    expect(canAccessJobmatching(admin, open)).toBe(true)
  })

  it('fermé : les entrées de la plateforme restent pour l’administration seulement', () => {
    vi.stubEnv('VITE_JOBMATCHING_OPEN', 'false')
    try {
      expect(canSeeJobmatching(visitor)).toBe(false)
      expect(canSeeJobmatching(student)).toBe(false)
      expect(canSeeJobmatching(admin)).toBe(true)
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('reste fermé dans la configuration de production', async () => {
    const features = (await import('../../scripts/deployment/production-features.json')).default
    expect(features.VITE_JOBMATCHING_OPEN).toBe('false')
  })
})
