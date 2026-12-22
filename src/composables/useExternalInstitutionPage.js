import { ref, watch } from 'vue'
import { fetchExternalInstitution, fetchPublicOffers } from '@/service/jobmatchingService'
import { toOfferCard } from '@/views/jobmatching/jobmatchingCatalog'

/** Fiche non partenaire et ses offres ouvertes (page bureau et écran mobile). */
export function useExternalInstitutionPage(idSource) {
  const institution = ref(null)
  const offers = ref([])
  const loading = ref(true)
  const failed = ref(false)
  const missing = ref(false)

  async function load() {
    const id = String(idSource() || '')
    loading.value = true
    failed.value = false
    missing.value = false
    try {
      const [record, rows] = await Promise.all([
        fetchExternalInstitution(id),
        fetchPublicOffers().catch((error) => {
          console.warn('[Jobmatching] Offres indisponibles.', error)
          return []
        }),
      ])
      institution.value = record
      missing.value = !record
      offers.value = rows
        .filter((row) => String(row.external_institution_id || '') === id)
        .map((row) => toOfferCard(row))
    } catch (error) {
      console.error('[Jobmatching] Fiche non partenaire indisponible.', error)
      failed.value = true
    } finally {
      loading.value = false
    }
  }

  watch(idSource, (next, previous) => {
    if (next && next !== previous) load()
  }, { immediate: true })

  return { institution, offers, loading, failed, missing, load }
}

/** Lien externe sûr (http ou https seulement). */
export function safeWebsite(url) {
  const value = String(url || '').trim()
  return /^https?:\/\//i.test(value) ? value : ''
}
