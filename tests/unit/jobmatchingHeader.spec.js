import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'

const userId = ref(null)
vi.mock('@/views/jobmatching/useJobmatchingChoices', () => ({ useJobmatchingChoices: () => ({ userId }) }))
vi.mock('vue-router', () => ({ useRoute: () => ({ path: '/jobmatching/matching', fullPath: '/jobmatching/matching?offre=42' }) }))

import JobmatchingHeader from '@/views/jobmatching/JobmatchingHeader.vue'

const RouterLink = {
  props: ['to'],
  template: '<a :data-to="JSON.stringify(to)"><slot /></a>',
}

function render() {
  return mount(JobmatchingHeader, { global: { stubs: { RouterLink, 'router-link': RouterLink } } })
}

describe('JobmatchingHeader', () => {
  beforeEach(() => { userId.value = null })

  it('propose « Se connecter » avec retour sur la page en cours quand personne n’est connecté', () => {
    const wrapper = render()
    const login = wrapper.find('.jm-nav__platform')
    expect(login.text()).toBe('Se connecter')
    expect(JSON.parse(login.attributes('data-to'))).toEqual({ path: '/home', query: { redirect: '/jobmatching/matching?offre=42' } })
    expect(wrapper.text()).not.toContain('Mon espace')
    expect(wrapper.find('.jm-nav__publish--guest-only').exists()).toBe(false)
  })

  it('ramène à hedsvs et garde un nom accessible complet une fois connecté', () => {
    userId.value = 'u1'
    const wrapper = render()
    const back = wrapper.find('.jm-nav__platform')
    expect(back.attributes('aria-label')).toBe('Retour à hedsvs')
    expect(back.attributes('data-to')).toBe('"/feed"')
    expect(wrapper.text()).toContain('Mon espace')
    // « Publier une offre » reste sur ordinateur, masqué sur téléphone pour un compte connecté.
    expect(wrapper.find('.jm-nav__publish--guest-only').text()).toBe('Publier une offre')
  })

  it('place le retour et le thème hors de la navigation principale', () => {
    const wrapper = render()
    const tools = wrapper.find('.jm-nav__tools')
    expect(tools.find('.jm-nav__platform').exists()).toBe(true)
    expect(tools.find('button.jm-theme').exists()).toBe(true)
    expect(wrapper.find('nav.jm-nav__links .jm-theme').exists()).toBe(false)
  })
})
