// Choix de l'étudiant connecté dans le jobmatching : favoris, offres écartées, candidatures.
// État partagé entre la homepage, le matching et « Mon jobmatching », chargé une fois par
// session ; chaque action est appliquée tout de suite à l'écran puis enregistrée.

import { computed, reactive, ref } from 'vue'
import { useAuthStore } from '@/stores/authStore'
import {
  addFavorite,
  clearDismissals,
  dismissOffer,
  fetchMyChoices,
  removeFavorite,
  undoDismiss,
} from '@/service/jobmatchingService'

const state = reactive({
  userId: null,
  favorites: new Set(),
  dismissed: new Set(),
  applied: new Set(),
})
const loaded = ref(false)
const unavailable = ref(false)
let pending = null

const replace = (key, next) => {
  state[key] = new Set(next)
}

async function load(userId, { force = false } = {}) {
  if (!userId) return
  if (!force && loaded.value && state.userId === userId) return
  if (pending && !force) return pending
  pending = (async () => {
    try {
      const choices = await fetchMyChoices()
      state.userId = userId
      replace('favorites', choices.favorites)
      replace('dismissed', choices.dismissed)
      replace('applied', choices.applied)
      unavailable.value = false
      loaded.value = true
    } catch (error) {
      console.warn('[Jobmatching] Choix de l’étudiant indisponibles.', error)
      unavailable.value = true
    } finally {
      pending = null
    }
  })()
  return pending
}

async function optimistic(key, offerId, add, save) {
  const before = new Set(state[key])
  const next = new Set(before)
  if (add) next.add(offerId)
  else next.delete(offerId)
  state[key] = next
  try {
    await save(offerId)
  } catch (error) {
    state[key] = before
    throw error
  }
}

export function useJobmatchingChoices() {
  const authStore = useAuthStore()
  const userId = computed(() => {
    const id = authStore.user?.id
    return id && id !== 'guest-user' ? id : null
  })

  return {
    userId,
    choices: state,
    loaded,
    unavailable,
    load: (options) => load(userId.value, options),
    isFavorite: (offerId) => state.favorites.has(offerId),
    hasApplied: (offerId) => state.applied.has(offerId),
    toggleFavorite: (offerId) =>
      state.favorites.has(offerId)
        ? optimistic('favorites', offerId, false, removeFavorite)
        : optimistic('favorites', offerId, true, addFavorite),
    like: (offerId) => optimistic('favorites', offerId, true, addFavorite),
    unlike: (offerId) => optimistic('favorites', offerId, false, removeFavorite),
    dismiss: (offerId) => optimistic('dismissed', offerId, true, dismissOffer),
    undoDismiss: (offerId) => optimistic('dismissed', offerId, false, undoDismiss),
    async resetDismissed() {
      const before = new Set(state.dismissed)
      state.dismissed = new Set()
      try {
        await clearDismissals()
      } catch (error) {
        state.dismissed = before
        throw error
      }
    },
    markApplied(offerId) {
      state.applied = new Set([...state.applied, offerId])
    },
    markWithdrawn(offerId) {
      const next = new Set(state.applied)
      next.delete(offerId)
      state.applied = next
    },
  }
}
