import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const calls = vi.hoisted(() => [])
vi.mock('@/supabase.js', () => {
  const builder = (table) => {
    const query = {}
    for (const method of ['select', 'order', 'eq', 'insert', 'update', 'single']) {
      query[method] = (...args) => { calls.push([table, method, ...args]); return query }
    }
    query.then = (resolve) => resolve({ data: [], error: null })
    return query
  }
  return { supabase: { from: (table) => builder(table) } }
})

import { useModulesStore } from '@/views/planning/stores/modulesStore.js'
import { useCoursesStore } from '@/views/planning/stores/coursesStore.js'
import { useCalendarCellsStore } from '@/views/planning/stores/calendarCellsStore.js'
import { isLinkedModuleId } from '@/views/planning/moduleLink.js'

const selectOf = (table) => calls.find(([t, method]) => t === table && method === 'select')[2]

describe('colonnes du calendrier', () => {
  beforeEach(() => {
    calls.length = 0
    setActivePinia(createPinia())
  })

  it('lit title sous le nom name et ne demande aucun responsable', async () => {
    await useModulesStore().fetchAll()
    expect(selectOf('modules')).toContain('name:title')
    expect(selectOf('modules')).not.toMatch(/responsable|coordinateur/)
    expect(calls).toContainEqual(['modules', 'order', 'title', { ascending: true }])
  })

  it('enregistre le nom du module dans title', async () => {
    const store = useModulesStore()
    await store.createOne({ code: 'M1', name: 'Module 1' })
    await store.updateOne(3, { color: '#fff' })
    expect(calls).toContainEqual(['modules', 'insert', { code: 'M1', title: 'Module 1' }])
    expect(calls).toContainEqual(['modules', 'update', { color: '#fff' }])
  })

  it('n\'embarque pas une relation cours/module absente de la base', async () => {
    await useCoursesStore().fetchAll()
    expect(selectOf('courses')).toBe('*')
  })

  it('n\'interroge pas un UUID avec un identifiant entier', async () => {
    expect(isLinkedModuleId(12)).toBe(false)
    expect(isLinkedModuleId('3f2504e0-4f89-41d3-9a0c-0305e82c3301')).toBe(true)
    await expect(useCoursesStore().fetchByModule(12)).resolves.toEqual([])
    await expect(useCalendarCellsStore().fetchByModule('12')).resolves.toEqual([])
    expect(calls).toEqual([])
  })
})
