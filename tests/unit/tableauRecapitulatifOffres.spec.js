import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ createWorkbook: vi.fn(), toastAdd: vi.fn() }))

vi.mock('@/stores/placesStore', () => ({
  usePlacesStore: () => ({
    loading: false,
    fetchPlaces: vi.fn(),
    places: [
      { PlaceId: 1, InstitutionId: 1, PFP1A: { 2027: 2 }, pfp1a_proposition: { 2027: 1 }, PFP2: { 2027: 9 } },
      { PlaceId: 2, InstitutionId: 2, PFP2: { 2027: 4, 2028: 5 }, pfp2_proposition: { 2027: 4 } }
    ]
  })
}))
vi.mock('@/stores/institutionsStore', () => ({
  useInstitutionsStore: () => ({
    fetchInstitutions: vi.fn(),
    institutions: [{ InstitutionId: 1, Name: 'Clinique A' }, { InstitutionId: 2, Name: 'Hôpital B' }]
  })
}))
vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: mocks.toastAdd }) }))
vi.mock('@/components/admin/layouts/AdminLayout.vue', () => ({ default: { template: '<div><slot /></div>' } }))
vi.mock('@/utils/offersRecapExcelExport', () => ({ createOffersRecapWorkbook: mocks.createWorkbook }))

import TableauRecapitulatifOffres from '@/views/admin/formation-pratique/secretariat/TableauRecapitulatifOffres.vue'

const DropdownStub = { name: 'Dropdown', props: ['ariaLabel', 'options', 'modelValue'], template: '<div />' }
const ButtonStub = { name: 'Button', props: ['label'], template: '<button />' }

const mountView = () => mount(TableauRecapitulatifOffres, {
  global: {
    stubs: { RouterLink: true, DataTable: true, Column: true, InputText: true, Dropdown: DropdownStub, Button: ButtonStub }
  }
})

const dropdown = (wrapper, label) =>
  wrapper.findAllComponents(DropdownStub).find(item => item.props('ariaLabel') === label)
const values = component => component.props('options').map(option => option.value)
const select = (component, value) => component.vm.$emit('update:modelValue', value)

describe('TableauRecapitulatifOffres', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-23T10:00:00'))
    vi.clearAllMocks()
    mocks.createWorkbook.mockReturnValue({ xlsx: { writeBuffer: async () => new ArrayBuffer(0) } })
    URL.createObjectURL = vi.fn(() => 'blob:test')
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('propose 2027 et 2028 et adapte les classes à l’année', async () => {
    const wrapper = mountView()
    expect(values(dropdown(wrapper, 'Année'))).toEqual(['2025', '2026', '2027', '2028'])
    expect(values(dropdown(wrapper, 'Classe'))).toEqual(['all', 'BA26', 'BA25', 'BA24'])

    await select(dropdown(wrapper, 'Classe'), 'BA24')
    await select(dropdown(wrapper, 'Année'), '2028')
    expect(values(dropdown(wrapper, 'Classe'))).toEqual(['all', 'BA27', 'BA26', 'BA25'])
    expect(dropdown(wrapper, 'Classe').props('modelValue')).toBe('all')
  })

  it('limite les PFP à ceux de la classe choisie', async () => {
    const wrapper = mountView()
    await select(dropdown(wrapper, 'Type PFP'), 'PFP2')
    await select(dropdown(wrapper, 'Classe'), 'BA26')
    await wrapper.vm.$nextTick()

    expect(values(dropdown(wrapper, 'Type PFP'))).toEqual(['all', 'PFP1A', 'PFP1B'])
    expect(dropdown(wrapper, 'Type PFP').props('modelValue')).toBe('all')
  })

  it('exporte uniquement ce que les filtres affichent', async () => {
    const wrapper = mountView()
    await select(dropdown(wrapper, 'Classe'), 'BA26')
    await select(dropdown(wrapper, 'Affichage'), 'with_proposals')
    await wrapper.vm.$nextTick()
    await wrapper.findAllComponents(ButtonStub).find(item => item.props('label') === 'Excel').trigger('click')
    await vi.waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled())

    const exported = mocks.createWorkbook.mock.calls[0][1]
    expect(exported.rows.map(row => row.institutionName)).toEqual(['Clinique A'])
    expect(exported.pfps).toEqual([
      { pfp: 'PFP1A', targetClass: 'BA26' },
      { pfp: 'PFP1B', targetClass: 'BA26' }
    ])
    expect(exported.rows[0].metrics.PFP1A).toMatchObject({ offers: 2, proposals: 1 })
    expect(exported.yearLabel).toBe('2026-2027')
    expect(exported.filterLabels).toEqual(['classe BA26', 'avec proposition'])
  })
})
