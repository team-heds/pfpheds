// Charge l'aperçu jobmatching du compte connecté pour le profil (ordinateur et mobile).

import { computed, ref } from 'vue'
import { fetchMyApplications, fetchMyFavorites } from '@/service/jobmatchingService'
import { activeApplicationsCount, favoriteLine, openFavorites, summaryDetail } from './jobmatchingProfileSummary'

export function useJobmatchingProfileSummary() {
  const favorites = ref([])
  const applications = ref([])
  const loading = ref(false)
  const failed = ref(false)
  const loaded = ref(false)

  async function load() {
    loading.value = true
    failed.value = false
    try {
      const [favs, apps] = await Promise.all([fetchMyFavorites(), fetchMyApplications()])
      favorites.value = favs
      applications.value = apps
      loaded.value = true
    } catch (error) {
      console.warn('[Jobmatching] Aperçu du profil indisponible.', error)
      failed.value = true
    } finally {
      loading.value = false
    }
  }

  const open = computed(() => openFavorites(favorites.value))
  const lines = computed(() => open.value.slice(0, 3).map((row) => favoriteLine(row)))
  const applicationsCount = computed(() => activeApplicationsCount(applications.value))
  const detail = computed(() => summaryDetail({ favorites: open.value.length, applications: applicationsCount.value }))

  return { load, loading, failed, loaded, open, lines, applicationsCount, detail }
}
