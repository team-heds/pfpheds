import { flushPromises, mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import Dropdown from 'primevue/dropdown'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ tables: {}, updates: [], updateResult: null, toast: vi.fn() }))

vi.mock('@/supabase', () => ({
  supabase: {
    from: (table) => {
      let changes = null
      const query = {
        select: () => query,
        in: () => query,
        eq: () => query,
        order: () => query,
        update: (values) => { changes = values; return query },
        then: (resolve, reject) => {
          if (!changes) return Promise.resolve({ data: h.tables[table], error: null }).then(resolve, reject)
          h.updates.push(changes)
          return Promise.resolve(h.updateResult ?? { data: [changes], error: null }).then(resolve, reject)
        }
      }
      return query
    }
  }
}))
vi.mock('@/service/studentDirectoryService', () => ({
  getAllStudents: async () => [{ user_id: 'u1', display_name: 'Ana Roy', classe: 'BA25' }]
}))
vi.mock('@/stores/placesStore', () => ({ usePlacesStore: () => ({ places: [], fetchPlaces: vi.fn() }) }))
vi.mock('@/components/admin/layouts/AdminLayout.vue', () => ({ default: { template: '<div><slot /></div>' } }))
vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: h.toast }) }))

import PlacesAssignmentView from '@/views/admin/pfp/PlacesAssignmentView.vue'

const PRINCIPAL = 'Sélectionner un praticien'
const SECOND = 'Ajouter un 2e praticien'

const mountView = async () => {
  const wrapper = mount(PlacesAssignmentView, {
    global: { plugins: [PrimeVue], stubs: { DataTable: false, Column: false, Dropdown: false } }
  })
  wrapper.findAllComponents(Dropdown)
    .find(d => d.props('options')?.some(o => o.value === 'ALL'))
    .vm.$emit('update:modelValue', 'ALL')
  await flushPromises()
  const dropdown = (placeholder) => wrapper.findAllComponents(Dropdown).find(d => d.props('placeholder') === placeholder)
  const choose = async (placeholder, value) => {
    dropdown(placeholder).vm.$emit('update:modelValue', value)
    await flushPromises()
  }
  return { dropdown, choose, options: (placeholder) => dropdown(placeholder).props('options').map(o => o.value) }
}

describe('validation des places : praticiens formateurs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    h.updates = []
    h.updateResult = null
    h.tables = {
      student_result_vote: [{
        id: 'r1', user_id: 'u1', pfp_type: 'PFP2', year: '2027', status: 'published', assigned_rank: 1,
        assigned_place_id: 'a', assigned_praticien_id: 1, assigned_praticien_2_id: null
      }],
      places: [
        { PlaceId: 'a', NomPlace: 'Ortho', InstitutionId: 'sion', InstitutionName: 'Hôpital de Sion', praticiensFormateurs: ['1'] },
        { PlaceId: 'b', NomPlace: 'Med', InstitutionId: 'sion', InstitutionName: 'Hôpital de Sion', praticiensFormateurs: ['2'] },
        { PlaceId: 'c', NomPlace: 'Ambu', InstitutionId: 'chuv', InstitutionName: 'CHUV', praticiensFormateurs: ['9'] }
      ],
      praticiens_formateurs: [
        { id: 1, prenom: 'Léo', nom: 'Blanc' },
        { id: 2, prenom: 'Zoé', nom: 'Favre' },
        { id: 9, prenom: 'Max', nom: 'Autre' }
      ]
    }
  })

  it("laisse changer un praticien auto-assigné, parmi ceux de l'institution", async () => {
    const view = await mountView()
    expect(view.dropdown(PRINCIPAL).props('disabled')).toBe(false)
    expect(view.options(PRINCIPAL)).toEqual([1, 2])
    expect(view.options(SECOND)).toEqual([2])

    await view.choose(PRINCIPAL, 2)
    expect(h.updates[0]).toMatchObject({ assigned_praticien_id: 2, assigned_praticien_2_id: null })
    expect(view.dropdown(PRINCIPAL).props('modelValue')).toBe(2)
  })

  it('enregistre et affiche le nom du second praticien', async () => {
    const view = await mountView()
    await view.choose(SECOND, 2)
    expect(h.updates[0]).toMatchObject({ assigned_praticien_id: 1, assigned_praticien_2_id: 2 })
    expect(view.dropdown(SECOND).text()).toContain('Zoé Favre')
  })

  it("garde visible un praticien déjà enregistré hors de l'institution", async () => {
    h.tables.student_result_vote[0].assigned_praticien_id = 9
    const view = await mountView()
    expect(view.dropdown(PRINCIPAL).text()).toContain('Max Autre')
    expect(view.options(SECOND)).toEqual([1, 2])
  })

  it("n'affiche pas comme enregistré un praticien absent de la base", async () => {
    h.tables.student_result_vote[0].assigned_praticien_id = null
    const view = await mountView()
    expect(view.dropdown(PRINCIPAL).props('modelValue')).toBeNull()
    await view.choose(PRINCIPAL, 1)
    expect(h.updates[0]).toMatchObject({ assigned_praticien_id: 1 })
  })

  it("signale l'échec et garde l'ancien choix si aucune ligne n'est modifiée", async () => {
    h.updateResult = { data: [], error: null }
    const view = await mountView()
    await view.choose(PRINCIPAL, 2)
    expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error', summary: 'Non enregistré' }))
    expect(view.dropdown(PRINCIPAL).props('modelValue')).toBe(1)
    expect(view.dropdown(PRINCIPAL).props('disabled')).toBe(false)
  })
})
