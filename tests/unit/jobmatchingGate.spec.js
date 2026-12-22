import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'

const stores = vi.hoisted(() => ({ auth: null, user: null }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => stores.auth }))
vi.mock('@/stores/userStore', () => ({ useUserStore: () => stores.user }))
vi.mock('@/views/jobmatching/JobmatchingSoonView.vue', () => ({
  default: { props: ['loggedIn'], template: '<p class="soon">Bientôt disponible {{ loggedIn ? "connecté" : "visiteur" }}</p>' },
}))

import JobmatchingGate from '@/views/jobmatching/JobmatchingGate.vue'

const realPage = { template: '<p class="real">Offres</p>' }
const load = vi.fn(() => Promise.resolve({ default: realPage }))

function setup(profile) {
  const user = profile ? { id: 'u1' } : null
  stores.auth = reactive({ user, session: user ? { user } : null, initialized: true, initializeAuth: vi.fn(async () => null) })
  stores.user = reactive({
    user,
    profile: null,
    init: vi.fn(async () => {}),
    fetchProfile: vi.fn(async function () { stores.user.profile = profile; return profile }),
  })
}

async function render() {
  const wrapper = mount(JobmatchingGate, { props: { load } })
  // Les pages (réelle ou d'attente) sont des composants asynchrones.
  await vi.waitFor(() => {
    if (!wrapper.find('.soon').exists() && !wrapper.find('.real').exists()) throw new Error('pas encore rendu')
  })
  return wrapper
}

const student = { role: 'EtudiantPhysio', is_active: true }
const admin = { role: 'admin', is_active: true }

describe('garde des pages du jobmatching', () => {
  afterEach(() => { vi.unstubAllEnvs(); load.mockClear() })

  it('fermé : un visiteur voit « Bientôt disponible » sans charger la page', async () => {
    setup(null)
    const wrapper = await render()
    expect(wrapper.find('.soon').text()).toContain('visiteur')
    expect(wrapper.find('.real').exists()).toBe(false)
    expect(load).not.toHaveBeenCalled()
  })

  it('fermé : un étudiant connecté voit aussi la page d’attente', async () => {
    setup(student)
    const wrapper = await render()
    expect(wrapper.find('.soon').text()).toContain('connecté')
    expect(load).not.toHaveBeenCalled()
  })

  it('fermé : l’administration voit la vraie page, une fois le profil chargé', async () => {
    setup(admin)
    const wrapper = await render()
    expect(stores.user.fetchProfile).toHaveBeenCalled()
    expect(wrapper.find('.soon').exists()).toBe(false)
    expect(wrapper.find('.real').exists()).toBe(true)
  })

  it('ouvert : tout le monde voit la vraie page', async () => {
    vi.stubEnv('VITE_JOBMATCHING_OPEN', 'true')
    for (const profile of [null, student, admin]) {
      setup(profile)
      const wrapper = await render()
      expect(wrapper.find('.real').exists()).toBe(true)
      expect(wrapper.find('.soon').exists()).toBe(false)
    }
  })
})
