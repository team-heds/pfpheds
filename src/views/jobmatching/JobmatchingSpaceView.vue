<template>
  <div class="jm" :class="{ 'jm--dark': isDark }">
    <div class="jm-top">
      <JobmatchingHeader />

      <section class="jm-wrap jm-space__head">
        <h1 class="jm-space__title">Mon espace</h1>
        <p class="jm-space__lead">Tes candidatures avec leur suivi, et les offres que tu as aimées.</p>
        <div class="jm-space__tabs" role="tablist" aria-label="Mon espace">
          <button
            v-for="item in tabs"
            :id="`jm-tab-${item.key}`"
            :key="item.key"
            type="button"
            role="tab"
            class="jm-space__tab"
            :class="{ 'is-active': tab === item.key }"
            :aria-selected="tab === item.key ? 'true' : 'false'"
            :aria-controls="`jm-panel-${item.key}`"
            @click="selectTab(item.key)"
          >
            {{ item.label }}
            <span class="jm-space__count">{{ item.count }}</span>
          </button>
        </div>
      </section>
    </div>

    <main class="jm-wrap jm-space__body">
      <p v-if="loading" class="jm-space__empty" role="status">Chargement…</p>
      <p v-else-if="loadError" class="jm-space__empty" role="alert">{{ loadError }}</p>

      <section
        v-else-if="tab === 'candidatures'"
        id="jm-panel-candidatures"
        role="tabpanel"
        aria-labelledby="jm-tab-candidatures"
        class="jm-space__list"
      >
        <article v-for="item in applications" :key="item.id" class="jm-row">
          <div class="jm-row__main">
            <span class="jm-row__inst">{{ item.institution_name }} · {{ item.locality }} ({{ item.canton }})</span>
            <h2 class="jm-row__title">{{ item.title }}</h2>
            <span class="jm-small">Envoyée le {{ shortDate(item.created_at) }}<template v-if="item.updated_at && item.status !== 'envoyee'"> · mise à jour le {{ shortDate(item.updated_at) }}</template></span>
          </div>
          <div class="jm-row__side">
            <span class="jm-status" :class="`jm-status--${statusTone(item.status)}`">{{ statusLabel(item.status) }}</span>
            <div class="jm-row__actions">
              <router-link v-if="item.offer_open" class="jm-link" :to="{ path: '/jobmatching', query: { offre: item.offer_id } }">Voir l’offre</router-link>
              <button
                v-if="canWithdraw(item)"
                type="button"
                class="jm-link jm-link--quiet"
                :disabled="busy === item.id"
                @click="withdraw(item)"
              >
                {{ confirmId === item.id ? 'Confirmer le retrait' : 'Retirer' }}
              </button>
            </div>
          </div>
        </article>
        <div v-if="!applications.length" class="jm-space__empty">
          <p>Tu n’as pas encore postulé. Les offres « Sur hedsvs » se postulent en un clic, avec un mot pour l’institution.</p>
          <router-link to="/jobmatching/matching" class="jm-btn jm-btn--yellow jm-btn--sm">Ouvrir le matching</router-link>
        </div>
      </section>

      <section
        v-else
        id="jm-panel-favoris"
        role="tabpanel"
        aria-labelledby="jm-tab-favoris"
        class="jm-space__list"
      >
        <article v-for="item in favorites" :key="item.offer_id" class="jm-row" :class="{ 'is-closed': !item.offer_open }">
          <div class="jm-row__main">
            <span class="jm-row__inst">{{ item.institution_name }} · {{ item.locality }} ({{ item.canton }})</span>
            <h2 class="jm-row__title">{{ item.title }}</h2>
            <span class="jm-small">{{ typeLabel(item.offer_type) }} · {{ domainLabel(item.domain) }}</span>
          </div>
          <div class="jm-row__side">
            <span class="jm-status" :class="deadlineClass(item)">{{ deadlineText(item) }}</span>
            <div class="jm-row__actions">
              <router-link v-if="item.offer_open" class="jm-link" :to="{ path: '/jobmatching', query: { offre: item.offer_id } }">
                {{ hasApplied(item.offer_id) ? 'Voir l’offre' : 'Voir et postuler' }}
              </router-link>
              <button type="button" class="jm-link jm-link--quiet" :disabled="busy === item.offer_id" @click="unlike(item)">Retirer</button>
            </div>
          </div>
        </article>
        <div v-if="!favorites.length" class="jm-space__empty">
          <p>Aucun favori pour le moment. Dans le matching, « J’aime » garde une offre ici avec sa date limite.</p>
          <router-link to="/jobmatching/matching" class="jm-btn jm-btn--yellow jm-btn--sm">Ouvrir le matching</router-link>
        </div>
      </section>

      <p v-if="actionError" class="jm-space__error" role="alert">{{ actionError }}</p>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import './jobmatching-fonts.css'
import './jobmatching-theme.css'
import JobmatchingHeader from './JobmatchingHeader.vue'
import { useJobmatchingTheme } from './useJobmatchingTheme'
import { useJobmatchingChoices } from './useJobmatchingChoices'
import {
  APPLICATION_STATUSES,
  applicationStatusLabel,
  daysUntil,
  domainLabel,
  formatShortDate,
  offerTypeLabel,
} from './jobmatchingCatalog'
import {
  fetchMyApplications,
  fetchMyFavorites,
  jobmatchingErrorMessage,
  withdrawApplication,
} from '@/service/jobmatchingService'

const route = useRoute()
const router = useRouter()
const { isDark } = useJobmatchingTheme()
const jobChoices = useJobmatchingChoices()

const tab = ref(route.query.onglet === 'favoris' ? 'favoris' : 'candidatures')
const applications = ref([])
const favorites = ref([])
const loading = ref(true)
const loadError = ref('')
const actionError = ref('')
const busy = ref(null)
const confirmId = ref(null)

const tabs = computed(() => [
  { key: 'candidatures', label: 'Candidatures', count: applications.value.filter((item) => item.status !== 'retiree').length },
  { key: 'favoris', label: 'Favoris', count: favorites.value.length },
])

const statusLabel = applicationStatusLabel
const statusTone = (status) => APPLICATION_STATUSES.find((item) => item.key === status)?.tone || 'neutral'
const typeLabel = offerTypeLabel
const shortDate = (value) => (value ? formatShortDate(String(value).slice(0, 10)) : '')
const canWithdraw = (item) => ['envoyee', 'vue', 'entretien'].includes(item.status)
const hasApplied = (offerId) => jobChoices.hasApplied(offerId)

function deadlineText(item) {
  if (!item.offer_open) return 'Fermée'
  const days = daysUntil(item.deadline)
  if (days <= 0) return 'Ferme aujourd’hui'
  if (days === 1) return 'Ferme demain'
  if (days <= 14) return `Ferme dans ${days} jours`
  return `Jusqu’au ${formatShortDate(item.deadline)}`
}
function deadlineClass(item) {
  if (!item.offer_open) return 'jm-status--muted'
  return daysUntil(item.deadline) <= 7 ? 'jm-status--soon' : 'jm-status--neutral'
}

function selectTab(key) {
  tab.value = key
  confirmId.value = null
  router.replace({ query: { ...route.query, onglet: key === 'favoris' ? 'favoris' : undefined } })
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const [apps, favs] = await Promise.all([fetchMyApplications(), fetchMyFavorites(), jobChoices.load()])
    applications.value = apps
    favorites.value = favs
  } catch (error) {
    console.warn('[Jobmatching] Espace indisponible.', error)
    loadError.value = 'Ton espace n’a pas pu être chargé. Vérifie ta connexion et recharge la page.'
  } finally {
    loading.value = false
  }
}

async function withdraw(item) {
  if (confirmId.value !== item.id) {
    confirmId.value = item.id
    return
  }
  busy.value = item.id
  actionError.value = ''
  try {
    if (await withdrawApplication(item.id)) {
      item.status = 'retiree'
      jobChoices.markWithdrawn(item.offer_id)
    }
  } catch (error) {
    actionError.value = jobmatchingErrorMessage(error)
  } finally {
    busy.value = null
    confirmId.value = null
  }
}

async function unlike(item) {
  busy.value = item.offer_id
  actionError.value = ''
  try {
    await jobChoices.unlike(item.offer_id)
    favorites.value = favorites.value.filter((entry) => entry.offer_id !== item.offer_id)
  } catch (error) {
    actionError.value = jobmatchingErrorMessage(error)
  } finally {
    busy.value = null
  }
}

onMounted(() => {
  document.title = 'Mon espace · jobmatching'
  load()
})
</script>

<style scoped>
.jm-space__head { padding-top: 48px; padding-bottom: 28px; display: flex; flex-direction: column; gap: 12px; }
.jm-space__title { font-family: var(--jm-display); font-weight: 900; font-size: clamp(38px, 5vw, 60px); line-height: 1; letter-spacing: -0.03em; }
.jm-space__lead { font-size: 18px; color: var(--jm-muted); }
.jm-space__tabs { margin-top: 12px; display: flex; gap: 6px; padding: 6px; align-self: flex-start; background: var(--jm-surface); border: 1px solid var(--jm-line); border-radius: 999px; }
.jm-space__tab {
  min-height: 44px; padding: 0 18px; border: 0; border-radius: 999px; background: transparent; color: var(--jm-ink);
  font: inherit; font-weight: 700; font-size: 16px; display: inline-flex; align-items: center; gap: 10px; cursor: pointer;
  -webkit-tap-highlight-color: transparent; user-select: none;
}
.jm-space__tab.is-active { background: var(--jm-yellow); color: var(--jm-on-yellow); }
.jm-space__count { min-width: 24px; padding: 2px 8px; border-radius: 999px; background: var(--jm-panel); font-size: 13px; font-variant-numeric: tabular-nums; box-sizing: border-box; }
.jm-space__tab.is-active .jm-space__count { background: rgba(255, 255, 255, 0.55); }

.jm-space__body { padding-bottom: calc(72px + env(safe-area-inset-bottom)); }
.jm-space__list { display: flex; flex-direction: column; gap: 12px; }
.jm-space__empty {
  display: flex; flex-direction: column; align-items: flex-start; gap: 16px; padding: 28px; border-radius: 24px;
  background: var(--jm-surface); border: 1px solid var(--jm-line); font-size: 17px; color: var(--jm-muted);
}
.jm-space__error { margin-top: 16px; color: #b3261e; font-weight: 500; }
.jm--dark .jm-space__error { color: #ffb4ab; }

.jm-row {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; padding: 20px 22px;
  background: var(--jm-surface); border: 1px solid var(--jm-line); border-radius: 24px;
}
.jm-row.is-closed { opacity: 0.72; }
.jm-row__main { flex: 1 1 320px; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.jm-row__inst { font-size: 14px; color: var(--jm-muted); overflow-wrap: anywhere; }
.jm-row__title { font-family: var(--jm-display); font-weight: 700; font-size: 22px; line-height: 1.15; overflow-wrap: anywhere; }
.jm-row__side { display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
.jm-row__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; }

.jm-status { padding: 6px 12px; border-radius: 999px; font-size: 14px; font-weight: 700; white-space: nowrap; }
.jm-status--neutral { background: var(--jm-panel); }
.jm-status--good, .jm-status--soon { background: var(--jm-yellow); color: var(--jm-on-yellow); }
.jm-status--muted { background: transparent; border: 1px solid var(--jm-line-strong); color: var(--jm-soft); font-weight: 500; }

.jm-link {
  min-height: 44px; padding: 0 14px; border: 0; border-radius: 999px; background: transparent; color: var(--jm-ink);
  font: inherit; font-weight: 700; font-size: 15px; display: inline-flex; align-items: center; text-decoration: underline;
  text-underline-offset: 4px; cursor: pointer; -webkit-tap-highlight-color: transparent;
}
.jm-link--quiet { color: var(--jm-soft); font-weight: 500; }
.jm-link:disabled { opacity: 0.6; cursor: progress; }
@media (hover: hover) {
  .jm-link:hover { background: var(--jm-panel); }
  .jm-space__tab:not(.is-active):hover { background: var(--jm-panel); }
}
.jm-link:active, .jm-space__tab:active { transform: scale(0.98); }

@media (max-width: 640px) {
  .jm-space__head { padding-top: 32px; }
  .jm-space__tabs { align-self: stretch; }
  .jm-space__tab { flex: 1; justify-content: center; }
  .jm-row { padding: 18px; }
  .jm-row__side { flex-basis: 100%; flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
  .jm-row__actions { flex-wrap: nowrap; margin-left: -14px; }
}
</style>
