import { afterEach, describe, expect, it, vi } from 'vitest'

const stores = vi.hoisted(() => ({ user: { profile: null } }))
const fetchExternalInstitutions = vi.hoisted(() => vi.fn(async () => [{ id: 'x1', name: 'Cabinet' }]))
vi.mock('@/stores/userStore', () => ({ useUserStore: () => stores.user }))
vi.mock('@/service/jobmatchingService', () => ({ fetchExternalInstitutions }))

import { useExternalInstitutions } from '@/composables/useExternalInstitutions'

describe('fiches non partenaires dans les listes', () => {
  afterEach(() => { vi.unstubAllEnvs(); fetchExternalInstitutions.mockClear() })

  it('fermé : rien n’est chargé pour un étudiant ni pour un visiteur', async () => {
    for (const profile of [null, { role: 'EtudiantPhysio', is_active: true }]) {
      stores.user.profile = profile
      const { externalInstitutions, loadExternalInstitutions } = useExternalInstitutions()
      expect(await loadExternalInstitutions({ force: true })).toEqual([])
      expect(externalInstitutions.value).toEqual([])
    }
    expect(fetchExternalInstitutions).not.toHaveBeenCalled()
  })

  it('fermé : l’administration les voit toujours', async () => {
    stores.user.profile = { role: 'admin', is_active: true }
    const { loadExternalInstitutions } = useExternalInstitutions()
    expect(await loadExternalInstitutions({ force: true })).toHaveLength(1)
  })

  it('ouvert : tout le monde les voit', async () => {
    vi.stubEnv('VITE_JOBMATCHING_OPEN', 'true')
    stores.user.profile = null
    const { loadExternalInstitutions } = useExternalInstitutions()
    expect(await loadExternalInstitutions({ force: true })).toHaveLength(1)
  })
})
