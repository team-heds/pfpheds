import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { mount } from '@vue/test-utils'

vi.mock('@/config/gamificationFeatures', () => ({
  gamificationFeatures: { wordOfDay: true, quizzes: true, quizDuel: true },
}))

const { default: QuestCard } = await import('@/components/gamification/QuestCard.vue')
const { QUEST_STEP_ACTIONS, questStepGameLink } = await import('@/utils/questStepActions')

const dialog = {
  props: ['visible'],
  template: '<section v-if="visible" role="dialog"><slot name="header"/><slot/><slot name="footer"/></section>',
}
const RouterLink = { name: 'RouterLink', props: ['to'], template: '<a :href="to"><slot/></a>' }
const steps = [
  { id: 's1', step_order: 1, title: 'Se connecter', required: true, action_type: 'LOGIN' },
  { id: 's2', step_order: 2, title: 'Trouver le Mot', required: true, action_type: 'WORD_OF_WEEK' },
  { id: 's3', step_order: 3, title: 'Jouer un duel', required: true, action_type: 'QUIZ_DUEL' },
]

describe('étapes de quête validées par un jeu', () => {
  let wrapper
  const open = async (overrides) => {
    wrapper = mount(QuestCard, {
      props: {
        quest: {
          id: 'q', title: 'Premiers flocons', description: 'Test', difficulty: 'EASY', type: 'challenge',
          status: 'in_progress', progress: 33, xp_reward: 60, end_date: '2026-12-13T22:59:59Z', steps, ...overrides,
        },
      },
      global: { stubs: { Dialog: dialog, RouterLink } },
    })
    await wrapper.get('.quest-card-compact').trigger('click')
    return wrapper
  }
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-08T12:00:00Z')) })
  afterEach(() => { wrapper?.unmount(); vi.useRealTimers() })

  it('propose le jeu sur l’étape en cours seulement', async () => {
    await open({ current_step: 1 })
    const links = wrapper.findAll('.quest-step-play')
    expect(links).toHaveLength(1)
    expect(links[0].attributes('href')).toBe('/mot-de-la-semaine')
    expect(wrapper.get('.quest-steps-help').text()).toContain('même avant son étape')
  })

  it('ne propose aucun jeu sur une étape de connexion ou une quête terminée', async () => {
    await open({ current_step: 0 })
    expect(wrapper.find('.quest-step-play').exists()).toBe(false)
    wrapper.unmount()
    await open({ current_step: 3, status: 'completed', progress: 100 })
    expect(wrapper.find('.quest-step-play').exists()).toBe(false)
  })

  it('garde l’aide habituelle quand la quête n’a pas de jeu', async () => {
    await open({ current_step: 0, steps: [steps[0]] })
    expect(wrapper.get('.quest-steps-help').text()).not.toContain('même avant son étape')
  })

  it('n’ouvre pas un jeu fermé', () => {
    expect(questStepGameLink('QUIZ_DUEL', { quizDuel: false })).toBeNull()
    expect(questStepGameLink('QUIZ_DUEL', { quizDuel: true })).toBe('/duels')
    expect(questStepGameLink('LOGIN', {})).toBeNull()
    expect(questStepGameLink(undefined)).toBeNull()
  })

  it('ne propose à l’administration que des actions connues du serveur', () => {
    const migration = readFileSync('supabase/migrations/20261201110000_gamification_quest_game_steps.sql', 'utf8')
    QUEST_STEP_ACTIONS.forEach(({ value }) => expect(migration).toContain(`'${value}'`))
  })
})
