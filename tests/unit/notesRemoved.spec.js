import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const state = vi.hoisted(() => ({ rows: [] }))
vi.mock('@/supabase', () => {
  const query = { select: () => query, eq: () => query, order: () => Promise.resolve({ data: state.rows, error: null }) }
  return { supabase: { from: () => query } }
})

import appRoutes from '@/router/routes/apps.js'
import { addDynamicRoutesToRouter } from '@/composables/useDynamicRoutes'

const source = (file) => readFileSync(path.resolve(__dirname, '../../src', file), 'utf8')

describe('notes retirées', () => {
  it('renvoie /notes vers les outils', () => {
    expect(appRoutes.find((route) => route.path === '/notes').redirect).toBe('/outils')
  })

  it.each(['composables/useNavigationDestinations.js', 'views/apps/tools/ToolsView.vue', 'service/searchRouteCatalog.js'])('%s ne propose plus les notes', (file) => {
    expect(source(file)).not.toMatch(/\/notes|NotesWorkspaceView/)
  })

  it('ne laisse pas la route dynamique de la base remettre la page', async () => {
    state.rows = [{ path: '/notes', name: 'NotesWorkspaceView', component_path: '@/views/apps/notes/NotesWorkspaceView.vue', requires_auth: true, need: 'authenticated' }]
    const router = { getRoutes: () => [{ path: '/notes' }], hasRoute: () => false, removeRoute: vi.fn(), addRoute: vi.fn() }
    await addDynamicRoutesToRouter(router)
    expect(router.addRoute).not.toHaveBeenCalled()
  })
})
