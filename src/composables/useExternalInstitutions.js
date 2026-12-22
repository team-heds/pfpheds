import { ref } from 'vue'
import { fetchExternalInstitutions } from '@/service/jobmatchingService'
import { canAccessJobmatching } from '@/config/jobmatchingAccess'
import { useUserStore } from '@/stores/userStore'

// Liste partagée des fiches non partenaires, chargée une fois par session de page.
const items = ref([])
let pending = null
let loaded = false

export function useExternalInstitutions() {
  async function load({ force = false } = {}) {
    // Jobmatching fermé : pas de fiches non partenaires (ni d'appel) hors administration.
    if (!canAccessJobmatching(useUserStore().profile)) {
      items.value = []
      loaded = false
      return items.value
    }
    if (loaded && !force) return items.value
    if (!pending) {
      pending = fetchExternalInstitutions()
        .then((rows) => {
          items.value = rows
          loaded = true
          return rows
        })
        .catch((error) => {
          // Les partenaires restent affichés si les fiches ne se chargent pas.
          console.warn('[Institutions] Fiches non partenaires indisponibles.', error)
          return items.value
        })
        .finally(() => {
          pending = null
        })
    }
    return pending
  }
  return { externalInstitutions: items, loadExternalInstitutions: load }
}
