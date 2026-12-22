<template>
  <component :is="page" v-if="state === 'open'" v-bind="$attrs" />
  <JobmatchingSoonView v-else-if="state === 'closed'" :logged-in="loggedIn" />
  <div v-else class="jm-gate-wait" aria-busy="true" />
</template>

<script setup>
import { computed, defineAsyncComponent, markRaw, onMounted, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/authStore'
import { useUserStore } from '@/stores/userStore'
import { canAccessJobmatching, isJobmatchingOpen } from '@/config/jobmatchingAccess'

// Garde des pages du jobmatching : ouvertes à tous si VITE_JOBMATCHING_OPEN=true,
// sinon à l'administration seulement ; les autres voient « Bientôt disponible »,
// sans que la page réelle (et ses appels de données) ne soit chargée.
defineOptions({ inheritAttrs: false })
const props = defineProps({ load: { type: Function, required: true } })

const pickDefault = (module) => module?.default ?? module
const authStore = useAuthStore()
const userStore = useUserStore()
// Calculée : deux routes jobmatching peuvent réutiliser la même instance de garde.
const page = computed(() => markRaw(defineAsyncComponent(() => props.load().then(pickDefault))))
// Chargée à part : ses styles du jobmatching n'entrent pas dans le reste de la plateforme.
const JobmatchingSoonView = defineAsyncComponent(() => import('./JobmatchingSoonView.vue').then(pickDefault))
const resolved = ref(isJobmatchingOpen())
const loggedIn = computed(() => Boolean(userStore.user?.id || (authStore.user?.id && authStore.user.id !== 'guest-user')))
const state = computed(() => {
  if (isJobmatchingOpen()) return 'open'
  if (!resolved.value) return 'pending'
  return canAccessJobmatching(userStore.profile) ? 'open' : 'closed'
})

// Le profil doit être connu avant de choisir : un admin ne doit jamais voir la page d'attente.
async function resolveProfile() {
  try {
    await authStore.initializeAuth?.()
    await userStore.init({ session: authStore.session, sessionResolved: Boolean(authStore.initialized) })
    if (userStore.user && !userStore.profile) await userStore.fetchProfile()
  } catch (error) {
    console.warn('[Jobmatching] Profil indisponible, page d’attente affichée.', error)
  } finally {
    resolved.value = true
  }
}

onMounted(() => {
  if (!isJobmatchingOpen()) void resolveProfile()
})
watch(() => userStore.user?.id, (id, before) => {
  if (id === before || isJobmatchingOpen()) return
  resolved.value = false
  void resolveProfile()
})
</script>

<style scoped>
.jm-gate-wait { min-height: 100vh; }
</style>
