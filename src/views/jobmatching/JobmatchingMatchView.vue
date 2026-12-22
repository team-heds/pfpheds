<template>
  <div class="jm jm-mv" :class="{ 'jm--dark': isDark }">
    <div class="jm-top">
      <JobmatchingHeader />
    </div>

    <main class="jm-wrap jm-mv__main">
      <div class="jm-mv__bar">
        <div>
          <h1 class="jm-mv__title">Matching</h1>
          <p class="jm-mv__sub" aria-live="polite">
            <template v-if="loading">Chargement des offres…</template>
            <template v-else-if="queue.length">{{ queue.length }} {{ queue.length === 1 ? 'offre à découvrir' : 'offres à découvrir' }}, les plus proches de tes critères d’abord</template>
            <template v-else>Tu as vu toutes les offres ouvertes</template>
          </p>
        </div>
        <button type="button" class="jm-btn jm-btn--outline jm-btn--sm jm-mv__criteria" @click="openCriteria">
          Mes critères<span v-if="criteriaCount" class="jm-mv__badge">{{ criteriaCount }}</span>
        </button>
      </div>

      <p v-if="!loading && !preferences.saved && !loadError" class="jm-mv__hint">
        Choisis tes cantons, langues et domaines : les offres qui te correspondent passeront devant.
        <button type="button" class="jm-mv__hint-link" @click="openCriteria">Choisir mes critères</button>
      </p>

      <p v-if="loadError" class="jm-mv__panel" role="alert">{{ loadError }}</p>

      <section v-else-if="!loading" class="jm-mv__stage" aria-label="Offre à découvrir">
        <div v-if="current" class="jm-mv__deck">
          <div v-if="queue[2]" class="jm-mv__ghost jm-mv__ghost--2" aria-hidden="true"></div>
          <div v-if="queue[1]" class="jm-mv__ghost jm-mv__ghost--1" aria-hidden="true"></div>

          <article
            :key="current.id"
            class="jm-mv__card"
            :class="{ 'is-dragging': dragging, [`is-out-${leaving}`]: leaving }"
            :style="cardStyle"
            aria-roledescription="carte d’offre"
            :aria-label="`${current.title}, ${current.institution}`"
            @pointerdown="startDrag"
            @pointermove="moveDrag"
            @pointerup="endDrag"
            @pointercancel="cancelDrag"
          >
            <span class="jm-mv__stamp jm-mv__stamp--like" :style="{ opacity: likeOpacity }" aria-hidden="true">J’aime</span>
            <span class="jm-mv__stamp jm-mv__stamp--nope" :style="{ opacity: nopeOpacity }" aria-hidden="true">Pas pour moi</span>

            <div class="jm-mv__card-top">
              <span class="jm-mv__date" :class="{ 'is-soon': current.closingSoon }">{{ deadlineText(current) }}</span>
              <span class="jm-tag" :class="current.partner ? 'jm-tag--partner' : 'jm-tag--other'">
                {{ current.partner ? 'Partenaire HEdS' : 'Non partenaire' }}
              </span>
            </div>
            <p class="jm-mv__inst">{{ current.institution }}</p>
            <h2 class="jm-mv__card-title">{{ current.title }}</h2>
            <div class="jm-mv__tags">
              <span class="jm-tag">{{ current.type }}</span>
              <span class="jm-tag">{{ current.domain }}</span>
            </div>
            <dl class="jm-mv__facts">
              <div><dt>Lieu</dt><dd>{{ current.place }}</dd></div>
              <div><dt>Taux et durée</dt><dd>{{ current.rate }}</dd></div>
            </dl>
            <ul v-if="current.match.reasons.length" class="jm-mv__reasons" aria-label="Pourquoi cette offre">
              <li v-for="reason in current.match.reasons" :key="reason">{{ reason }}</li>
            </ul>
            <p v-if="current.description" class="jm-mv__desc">{{ current.description }}</p>
            <button type="button" class="jm-mv__more" @pointerdown.stop @click="openDetail(current)">Voir le détail et postuler</button>
          </article>
        </div>

        <div v-else class="jm-mv__done">
          <span class="jm-mv__done-mark" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M5 13l4 4 10-10" /></svg>
          </span>
          <h2 class="jm-mv__done-title">{{ offers.length ? 'Tu as tout vu' : 'Aucune offre ouverte' }}</h2>
          <p class="jm-mv__done-text">
            {{ offers.length
              ? 'De nouvelles offres arrivent au fil de l’année : reviens bientôt. Tes coups de cœur t’attendent dans ton espace.'
              : 'Les institutions publient leurs places tout au long de l’année. Reviens bientôt.' }}
          </p>
          <div class="jm-mv__done-actions">
            <router-link to="/jobmatching/mon-espace?onglet=favoris" class="jm-btn jm-btn--yellow jm-btn--sm">Mes favoris ({{ choices.favorites.size }})</router-link>
            <button v-if="dismissedOpenCount" type="button" class="jm-btn jm-btn--outline jm-btn--sm" @click="resetDismissed">
              {{ dismissedOpenCount === 1 ? 'Revoir l’offre écartée' : `Revoir les ${dismissedOpenCount} offres écartées` }}
            </button>
            <button v-if="lastAction" type="button" class="jm-btn jm-btn--outline jm-btn--sm" @click="undo">Annuler le dernier choix</button>
          </div>
        </div>

        <div v-if="current" class="jm-mv__actions">
          <button type="button" class="jm-mv__round" aria-label="Pas pour moi" aria-keyshortcuts="ArrowLeft" :disabled="Boolean(leaving)" @click="decide('nope')">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
          <button type="button" class="jm-mv__round jm-mv__round--sm" aria-label="Annuler le dernier choix" :disabled="!lastAction || Boolean(leaving)" @click="undo">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></svg>
          </button>
          <button type="button" class="jm-mv__round jm-mv__round--like" aria-label="J’aime" aria-keyshortcuts="ArrowRight" :disabled="Boolean(leaving)" @click="decide('like')">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-8-4.9-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 6.1-8 11-8 11z" /></svg>
          </button>
        </div>
        <p v-if="current" class="jm-mv__keys jm-small">Glisse la carte, ou utilise les flèches ← et → du clavier.</p>
        <p class="jm-mv__status" role="status">{{ announcement }}</p>
        <p v-if="actionError" class="jm-mv__error" role="alert">{{ actionError }}</p>
      </section>

      <p class="jm-mv__foot">
        <router-link to="/jobmatching/mon-espace?onglet=favoris">{{ choices.favorites.size }} dans tes favoris</router-link>
        <span aria-hidden="true">·</span>
        <router-link to="/jobmatching/mon-espace">Mes candidatures</router-link>
      </p>
    </main>

    <dialog ref="criteriaDialog" class="jm jm-dialog jm-mv__sheet" :class="{ 'jm--dark': isDark }" aria-labelledby="jm-criteria-title" @click.self="closeCriteria">
      <form class="jm-dialog__inner" @submit.prevent="saveCriteria">
        <div class="jm-dialog__head">
          <h2 id="jm-criteria-title" class="jm-mv__sheet-title">Mes critères</h2>
          <button type="button" class="jm-dialog__close" aria-label="Fermer" @click="closeCriteria">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <p class="jm-small">Les offres qui correspondent passent devant ; les autres restent dans la pile, plus loin.</p>

        <fieldset v-for="group in criteriaGroups" :key="group.key" class="jm-mv__group">
          <legend>{{ group.label }}</legend>
          <div class="jm-mv__chips">
            <label v-for="option in group.options" :key="option.key" class="jm-mv__chip">
              <input v-model="draft[group.key]" type="checkbox" :value="option.key" />
              <span>{{ option.label }}</span>
            </label>
          </div>
        </fieldset>

        <p v-if="criteriaError" class="jm-apply__error" role="alert">{{ criteriaError }}</p>
        <div class="jm-mv__sheet-actions">
          <button type="button" class="jm-btn jm-btn--outline jm-btn--sm" @click="clearDraft">Tout effacer</button>
          <button type="submit" class="jm-btn jm-btn--yellow jm-btn--sm" :disabled="savingCriteria">
            {{ savingCriteria ? 'Enregistrement…' : 'Enregistrer' }}
          </button>
        </div>
      </form>
    </dialog>

    <JobmatchingOfferDialog
      ref="offerDialog"
      :offer="detail"
      logged-in
      :applied="Boolean(detail && choices.applied.has(detail.id))"
      :favorite="Boolean(detail && choices.favorites.has(detail.id))"
      @closed="detail = null"
      @applied="onApplied"
      @toggle-favorite="toggleDetailFavorite"
    />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import './jobmatching-fonts.css'
import './jobmatching-theme.css'
import JobmatchingHeader from './JobmatchingHeader.vue'
import JobmatchingOfferDialog from './JobmatchingOfferDialog.vue'
import { useJobmatchingTheme } from './useJobmatchingTheme'
import { useJobmatchingChoices } from './useJobmatchingChoices'
import { CANTONS, DOMAIN_OPTIONS, LANGUAGE_OPTIONS, OFFER_TYPE_OPTIONS, daysUntil, formatShortDate, toOfferCard } from './jobmatchingCatalog'
import { buildMatchQueue, countCriteria } from './jobmatchingMatch'
import { fetchMyPreferences, fetchPublicOffers, jobmatchingErrorMessage, saveMyPreferences } from '@/service/jobmatchingService'

const SWIPE_DISTANCE = 110
const ROMAND_FIRST = ['VS', 'VD', 'GE', 'FR', 'NE', 'JU', 'BE', 'TI']

const { isDark } = useJobmatchingTheme()
const jobChoices = useJobmatchingChoices()
const choices = jobChoices.choices

const offers = ref([])
const loading = ref(true)
const loadError = ref('')
const actionError = ref('')
const announcement = ref('')
const preferences = reactive({ cantons: [], languages: [], domains: [], offerTypes: [], saved: false })
const draft = reactive({ cantons: [], languages: [], domains: [], offerTypes: [] })
const savingCriteria = ref(false)
const criteriaError = ref('')
const criteriaDialog = ref(null)
const offerDialog = ref(null)
const detail = ref(null)
const lastAction = ref(null)
const leaving = ref('')
const dragX = ref(0)
const dragY = ref(0)
const dragging = ref(false)
let dragOrigin = null
let leaveTimer = null

const criteriaGroups = [
  {
    key: 'cantons',
    label: 'Cantons',
    options: [
      ...ROMAND_FIRST.map((key) => CANTONS.find((canton) => canton.key === key)),
      ...CANTONS.filter((canton) => !ROMAND_FIRST.includes(canton.key)),
    ],
  },
  { key: 'languages', label: 'Langues de travail', options: LANGUAGE_OPTIONS },
  { key: 'domains', label: 'Domaines', options: DOMAIN_OPTIONS },
  { key: 'offerTypes', label: 'Types d’offre', options: OFFER_TYPE_OPTIONS },
]

const queue = computed(() =>
  buildMatchQueue(offers.value, {
    preferences,
    favorites: choices.favorites,
    dismissed: choices.dismissed,
    applied: choices.applied,
  }),
)
const current = computed(() => queue.value[0] || null)
const criteriaCount = computed(() => countCriteria(preferences))
const dismissedOpenCount = computed(() => offers.value.filter((offer) => choices.dismissed.has(offer.id)).length)

const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const cardStyle = computed(() => {
  if (leaving.value || (!dragX.value && !dragY.value)) return null
  return { transform: `translate(${dragX.value}px, ${dragY.value * 0.3}px) rotate(${dragX.value / 18}deg)` }
})
const likeOpacity = computed(() => (leaving.value === 'right' ? 1 : Math.min(1, Math.max(0, dragX.value / SWIPE_DISTANCE))))
const nopeOpacity = computed(() => (leaving.value === 'left' ? 1 : Math.min(1, Math.max(0, -dragX.value / SWIPE_DISTANCE))))

function deadlineText(offer) {
  const days = daysUntil(offer.deadline)
  if (days <= 0) return 'Ferme aujourd’hui'
  if (days === 1) return 'Ferme demain'
  if (days <= 14) return `Ferme dans ${days} jours`
  return `Jusqu’au ${formatShortDate(offer.deadline)}`
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const [rows, prefs] = await Promise.all([fetchPublicOffers(), fetchMyPreferences(), jobChoices.load()])
    offers.value = rows.map((row) => toOfferCard(row))
    Object.assign(preferences, prefs)
  } catch (error) {
    console.warn('[Jobmatching] Matching indisponible.', error)
    loadError.value = 'Les offres n’ont pas pu être chargées. Vérifie ta connexion et recharge la page.'
  } finally {
    loading.value = false
  }
}

// Décision sur la carte du dessus : animation de sortie, puis enregistrement.
function decide(kind) {
  const offer = current.value
  if (!offer || leaving.value) return
  actionError.value = ''
  leaving.value = kind === 'like' ? 'right' : 'left'
  clearTimeout(leaveTimer)
  leaveTimer = setTimeout(async () => {
    dragX.value = 0
    dragY.value = 0
    leaving.value = ''
    try {
      if (kind === 'like') await jobChoices.like(offer.id)
      else await jobChoices.dismiss(offer.id)
      lastAction.value = { kind, offer }
      announcement.value = kind === 'like'
        ? `${offer.title} ajoutée à tes favoris.`
        : `${offer.title} écartée.`
    } catch (error) {
      actionError.value = jobmatchingErrorMessage(error)
    }
  }, reduceMotion() ? 0 : 240)
}

async function undo() {
  const action = lastAction.value
  if (!action) return
  actionError.value = ''
  try {
    if (action.kind === 'like') await jobChoices.unlike(action.offer.id)
    else await jobChoices.undoDismiss(action.offer.id)
    lastAction.value = null
    announcement.value = `${action.offer.title} est revenue dans la pile.`
  } catch (error) {
    actionError.value = jobmatchingErrorMessage(error)
  }
}

async function resetDismissed() {
  actionError.value = ''
  try {
    await jobChoices.resetDismissed()
    lastAction.value = null
  } catch (error) {
    actionError.value = jobmatchingErrorMessage(error)
  }
}

// Glisser la carte (souris, doigt ou stylet).
function startDrag(event) {
  if (leaving.value || event.button > 0) return
  dragOrigin = { x: event.clientX, y: event.clientY }
  dragging.value = true
  event.currentTarget.setPointerCapture?.(event.pointerId)
}
function moveDrag(event) {
  if (!dragOrigin) return
  dragX.value = event.clientX - dragOrigin.x
  dragY.value = event.clientY - dragOrigin.y
}
function endDrag() {
  if (!dragOrigin) return
  dragOrigin = null
  dragging.value = false
  if (dragX.value > SWIPE_DISTANCE) decide('like')
  else if (dragX.value < -SWIPE_DISTANCE) decide('nope')
  else {
    dragX.value = 0
    dragY.value = 0
  }
}
function cancelDrag() {
  dragOrigin = null
  dragging.value = false
  dragX.value = 0
  dragY.value = 0
}

function onKeydown(event) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
  if (document.querySelector('dialog[open]')) return
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target?.tagName)) return
  if (event.key === 'ArrowRight') { event.preventDefault(); decide('like') }
  if (event.key === 'ArrowLeft') { event.preventDefault(); decide('nope') }
}

function openDetail(offer) {
  detail.value = offer
  requestAnimationFrame(() => offerDialog.value?.open())
}
function onApplied(offer) {
  jobChoices.markApplied(offer.id)
}
async function toggleDetailFavorite(offer) {
  try {
    await jobChoices.toggleFavorite(offer.id)
  } catch (error) {
    actionError.value = jobmatchingErrorMessage(error)
  }
}

function openCriteria() {
  draft.cantons = [...preferences.cantons]
  draft.languages = [...preferences.languages]
  draft.domains = [...preferences.domains]
  draft.offerTypes = [...preferences.offerTypes]
  criteriaError.value = ''
  criteriaDialog.value?.showModal?.()
}
function closeCriteria() {
  criteriaDialog.value?.close?.()
}
function clearDraft() {
  draft.cantons = []
  draft.languages = []
  draft.domains = []
  draft.offerTypes = []
}
async function saveCriteria() {
  savingCriteria.value = true
  criteriaError.value = ''
  const next = { cantons: [...draft.cantons], languages: [...draft.languages], domains: [...draft.domains], offerTypes: [...draft.offerTypes] }
  try {
    await saveMyPreferences(next, jobChoices.userId.value)
    Object.assign(preferences, next, { saved: true })
    closeCriteria()
    announcement.value = 'Critères enregistrés : la pile est triée à nouveau.'
  } catch (error) {
    criteriaError.value = jobmatchingErrorMessage(error)
  } finally {
    savingCriteria.value = false
  }
}

onMounted(() => {
  document.title = 'Matching · jobmatching'
  window.addEventListener('keydown', onKeydown)
  load()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  clearTimeout(leaveTimer)
})
</script>

<style scoped>
.jm-mv__main { padding-top: 36px; padding-bottom: calc(48px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 18px; }
.jm-mv__bar { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px; }
.jm-mv__title { font-family: var(--jm-display); font-weight: 900; font-size: clamp(36px, 5vw, 56px); line-height: 1; letter-spacing: -0.03em; }
.jm-mv__sub { margin-top: 8px !important; font-size: 16px; color: var(--jm-muted); }
.jm-mv__criteria { gap: 10px; background: var(--jm-surface); color: var(--jm-ink); font: inherit; font-weight: 700; cursor: pointer; }
.jm-mv__badge { min-width: 24px; height: 24px; padding: 0 6px; border-radius: 999px; background: var(--jm-yellow); color: var(--jm-on-yellow); display: inline-grid; place-items: center; font-size: 13px; box-sizing: border-box; }
.jm-mv__hint { padding: 14px 18px; border-radius: 18px; background: var(--jm-surface); border: 1px dashed var(--jm-line-strong); font-size: 15px; color: var(--jm-muted); }
.jm-mv__hint-link { margin-left: 6px; padding: 0; border: 0; background: none; color: var(--jm-ink); font: inherit; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.jm-mv__panel { padding: 24px; border-radius: 20px; background: var(--jm-surface); font-size: 17px; color: var(--jm-muted); }

.jm-mv__stage { display: flex; flex-direction: column; align-items: center; gap: 18px; }
.jm-mv__deck { position: relative; width: min(100%, 420px); height: min(560px, 64dvh); min-height: 440px; }
.jm-mv__ghost { position: absolute; inset: 0; border-radius: 28px; border: 1px solid var(--jm-line); }
.jm-mv__ghost--1 { background: var(--jm-yellow); transform: translateY(10px) rotate(-2.5deg) scale(0.98); border-color: transparent; }
.jm-mv__ghost--2 { background: var(--jm-surface-2); transform: translateY(18px) rotate(4deg) scale(0.96); }
.jm-mv__card {
  position: absolute; inset: 0; display: flex; flex-direction: column; gap: 10px; padding: 22px; box-sizing: border-box; overflow: hidden;
  background: var(--jm-surface); border: 1px solid var(--jm-line); border-radius: 28px; box-shadow: 0 24px 60px rgba(var(--jm-shadow), 0.16);
  touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; cursor: grab;
  transition: transform 0.24s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.24s ease-out;
}
.jm-mv__card.is-dragging { transition: none; cursor: grabbing; }
.jm-mv__card.is-out-right { transform: translateX(130%) rotate(16deg); opacity: 0; }
.jm-mv__card.is-out-left { transform: translateX(-130%) rotate(-16deg); opacity: 0; }
.jm-mv__stamp {
  position: absolute; top: 22px; z-index: 1; padding: 6px 14px; border-radius: 12px; border: 3px solid currentColor;
  font-family: var(--jm-display); font-weight: 900; font-size: 22px; text-transform: uppercase; letter-spacing: 0.04em; pointer-events: none;
}
.jm-mv__stamp--like { right: 22px; color: var(--jm-on-yellow); background: var(--jm-yellow); border-color: var(--jm-yellow); transform: rotate(8deg); }
.jm-mv__stamp--nope { left: 22px; color: var(--jm-ink); background: var(--jm-surface); transform: rotate(-8deg); }
.jm-mv__card-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.jm-mv__date { padding: 7px 12px; border-radius: 999px; background: var(--jm-panel); font-size: 14px; font-weight: 500; }
.jm-mv__date.is-soon { background: var(--jm-yellow); color: var(--jm-on-yellow); font-weight: 700; }
.jm-mv__inst { margin-top: 6px !important; font-size: 15px; color: var(--jm-muted); overflow-wrap: anywhere; }
.jm-mv__card-title { font-family: var(--jm-display); font-weight: 900; font-size: clamp(26px, 3.4vw, 32px); line-height: 1.05; letter-spacing: -0.02em; overflow-wrap: anywhere; }
.jm-mv__tags { display: flex; flex-wrap: wrap; gap: 6px; }
.jm-mv__facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 4px 0 0; padding: 14px; background: var(--jm-panel); border-radius: 16px; }
.jm-mv__facts dt { font-size: 12px; font-weight: 700; color: var(--jm-soft); }
.jm-mv__facts dd { margin: 2px 0 0; font-size: 15px; font-weight: 500; overflow-wrap: anywhere; }
.jm-mv__reasons { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; list-style: none; }
.jm-mv__reasons li { padding: 5px 11px; border-radius: 999px; border: 1.5px solid var(--jm-yellow); font-size: 13px; font-weight: 700; }
.jm-mv__desc {
  font-size: 15px; line-height: 1.5; color: var(--jm-muted); white-space: pre-line; overflow-wrap: anywhere;
  display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
}
.jm-mv__more {
  margin-top: auto; min-height: 44px; padding: 0 18px; border: 1px solid var(--jm-line-strong); border-radius: 999px; background: transparent;
  color: var(--jm-ink); font: inherit; font-weight: 700; font-size: 15px; cursor: pointer; align-self: flex-start;
}

.jm-mv__actions { display: flex; align-items: center; gap: 18px; }
.jm-mv__round {
  width: 68px; height: 68px; border: 1px solid var(--jm-line); border-radius: 999px; background: var(--jm-surface); color: var(--jm-ink);
  display: grid; place-items: center; cursor: pointer; box-shadow: 0 8px 20px rgba(var(--jm-shadow), 0.1);
  -webkit-tap-highlight-color: transparent; user-select: none; -webkit-touch-callout: none; transition: transform 0.15s ease-out;
}
.jm-mv__round--sm { width: 48px; height: 48px; }
.jm-mv__round--like { border: 0; background: var(--jm-yellow); color: var(--jm-on-yellow); }
.jm-mv__round:active:not(:disabled) { transform: scale(0.92); }
.jm-mv__round:disabled { opacity: 0.45; cursor: default; }
@media (hover: hover) {
  .jm-mv__round:hover:not(:disabled) { transform: scale(1.05); }
  .jm-mv__more:hover { background: var(--jm-panel); }
}
.jm-mv__keys { text-align: center; }
.jm-mv__status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.jm-mv__error { color: #b3261e; font-weight: 500; }
.jm--dark .jm-mv__error { color: #ffb4ab; }

.jm-mv__done {
  width: min(100%, 520px); box-sizing: border-box; display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 40px 28px;
  text-align: center; background: var(--jm-surface); border: 1px solid var(--jm-line); border-radius: 28px;
}
.jm-mv__done-mark { width: 56px; height: 56px; border-radius: 18px; background: var(--jm-yellow); color: var(--jm-on-yellow); display: grid; place-items: center; }
.jm-mv__done-title { font-family: var(--jm-display); font-weight: 900; font-size: 30px; }
.jm-mv__done-text { font-size: 16px; line-height: 1.5; color: var(--jm-muted); }
.jm-mv__done-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
.jm-mv__done-actions .jm-btn { align-self: center; font: inherit; font-weight: 700; cursor: pointer; }
.jm-mv__done-actions .jm-btn--outline { background: transparent; color: var(--jm-ink); }

.jm-mv__foot { display: flex; justify-content: center; gap: 10px; font-size: 15px; color: var(--jm-soft); }
.jm-mv__foot a { color: var(--jm-ink); font-weight: 700; text-underline-offset: 3px; }

.jm-mv__sheet-title { font-family: var(--jm-display); font-weight: 900; font-size: 28px; }
.jm-mv__group { margin: 0; padding: 0; border: 0; display: flex; flex-direction: column; gap: 10px; }
.jm-mv__group legend { padding: 0; margin-bottom: 10px; font-size: 14px; font-weight: 700; color: var(--jm-soft); }
.jm-mv__chips { display: flex; flex-wrap: wrap; gap: 8px; }
.jm-mv__chip { position: relative; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.jm-mv__chip input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
.jm-mv__chip span {
  min-height: 40px; padding: 0 14px; border: 1px solid var(--jm-line-strong); border-radius: 999px; display: inline-flex; align-items: center;
  font-size: 15px; font-weight: 500; user-select: none;
}
.jm-mv__chip input:checked + span { background: var(--jm-yellow); border-color: var(--jm-yellow); color: var(--jm-on-yellow); font-weight: 700; }
.jm-mv__chip input:focus-visible + span { outline: 3px solid var(--jm-yellow); outline-offset: 2px; }
.jm-mv__sheet-actions { display: flex; justify-content: flex-end; gap: 10px; padding-top: 8px; border-top: 1px solid var(--jm-line); }
.jm-mv__sheet-actions .jm-btn { align-self: center; font: inherit; font-weight: 700; cursor: pointer; }
.jm-mv__sheet-actions .jm-btn--outline { background: transparent; color: var(--jm-ink); }
.jm-mv__sheet-actions .jm-btn:disabled { opacity: 0.6; cursor: progress; }

@media (max-width: 640px) {
  .jm-mv__main { padding-top: 18px; gap: 12px; }
  .jm-mv__bar { flex-wrap: nowrap; align-items: center; }
  .jm-mv__title { font-size: 34px; }
  .jm-mv__sub { display: none; }
  .jm-mv__hint { padding: 10px 14px; font-size: 14px; }
  .jm-mv__stage { gap: 12px; }
  .jm-mv__deck { min-height: 340px; height: max(340px, calc(100dvh - 400px)); }
  .jm-mv__round { width: 60px; height: 60px; }
  .jm-mv__round--sm { width: 46px; height: 46px; }
  .jm-mv__card { padding: 18px; }
  .jm-mv__keys { display: none; }
  .jm-mv__sheet-actions { position: sticky; bottom: 0; background: var(--jm-surface); }
}

@media (prefers-reduced-motion: reduce) {
  .jm-mv__card, .jm-mv__round { transition: none; }
}
</style>
