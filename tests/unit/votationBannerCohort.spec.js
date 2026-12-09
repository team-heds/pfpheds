import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockProfile, mockClassSessions, mockAllSessions } = vi.hoisted(() => ({
  mockProfile: { value: null },
  mockClassSessions: vi.fn(),
  mockAllSessions: vi.fn()
}))

vi.mock('@/supabase', () => ({ supabase: { channel: vi.fn(), removeChannel: vi.fn() } }))
vi.mock('@/config/runtimeFeatures', () => ({ runtimeFeatures: { supabaseRealtime: false } }))
vi.mock('@/stores/userStore', () => ({
  useUserStore: () => ({
    get profile() { return mockProfile.value },
    user: { id: mockProfile.value?.user_id || null },
    fetchProfile: vi.fn()
  })
}))
vi.mock('@/service/votationSessionService', () => ({
  default: {
    getOpenSessionForClass: (...args) => mockClassSessions(...args),
    getAllActiveSessions: (...args) => mockAllSessions(...args)
  }
}))
vi.mock('@/service/votationEligibilityService', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, removeAssignedCampaigns: async (_userId, sessions) => sessions }
})

import VotationBanner from '@/components/social/library/VotationBanner.vue'

const pfp1a = { id: 'a', pfp_type: 'PFP1A', year: '2027', target_class: 'BA26', is_priority: false }
const pfp1b = { id: 'b', pfp_type: 'PFP1B', year: '2027', target_class: 'BA26', is_priority: false }

async function visibleSessionsFor(profile) {
  mockProfile.value = profile
  const vm = { openSessions: [] }
  await VotationBanner.methods.checkOpenSessions.call(vm)
  return vm.openSessions.map((s) => s.pfp_type)
}

describe('bandeau de votation et groupes PFP1A / PFP1B', () => {
  beforeEach(() => {
    mockClassSessions.mockResolvedValue([pfp1a, pfp1b])
    mockAllSessions.mockResolvedValue([pfp1a, pfp1b])
  })

  it('ne montre que la votation PFP1A à un étudiant du groupe PFP1A', async () => {
    expect(await visibleSessionsFor({ user_id: 'u1', classe: 'BA26', pfp_cohort: 'PFP1A' })).toEqual(['PFP1A'])
  })

  it('ne montre que la votation PFP1B à un étudiant du groupe PFP1B', async () => {
    expect(await visibleSessionsFor({ user_id: 'u2', classe: 'BA26', pfp_cohort: 'PFP1B' })).toEqual(['PFP1B'])
  })

  it('montre les deux sessions si la cohorte est inconnue', async () => {
    expect(await visibleSessionsFor({ user_id: 'u3', classe: 'BA26' })).toEqual(['PFP1A', 'PFP1B'])
  })
})
