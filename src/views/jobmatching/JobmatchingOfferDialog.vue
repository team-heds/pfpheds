<template>
  <dialog
    ref="dialog"
    class="jm jm-dialog"
    :class="{ 'jm--dark': isDark }"
    aria-labelledby="jm-dialog-title"
    @close="onClosed"
    @click.self="close"
  >
    <div
      v-if="offer"
      class="jm-dialog__inner"
      :style="dragOffset ? { transform: `translateY(${dragOffset}px)` } : null"
    >
      <div
        class="jm-dialog__grip"
        aria-hidden="true"
        @pointerdown="startDrag"
        @pointermove="moveDrag"
        @pointerup="endDrag"
        @pointercancel="endDrag"
      ></div>
      <div class="jm-dialog__head">
        <div class="jm-tags">
          <span class="jm-tag" :class="offer.partner ? 'jm-tag--partner' : 'jm-tag--other'">
            {{ offer.partner ? 'Partenaire HEdS' : 'Non partenaire' }}
          </span>
          <span class="jm-tag">{{ offer.type }}</span>
          <span class="jm-tag">{{ offer.domain }}</span>
        </div>
        <div class="jm-dialog__tools">
          <button
            v-if="!demo"
            type="button"
            class="jm-dialog__close jm-dialog__fav"
            :class="{ 'is-saved': favorite }"
            :aria-pressed="favorite ? 'true' : 'false'"
            :aria-label="favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'"
            @click="$emit('toggle-favorite', offer)"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" :fill="favorite ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-8-4.9-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 6.1-8 11-8 11z" /></svg>
          </button>
          <button type="button" class="jm-dialog__close" aria-label="Fermer" @click="close">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
      </div>
      <p class="jm-dialog__inst">
        <router-link v-if="offer.institutionId" :to="`/institution/${offer.institutionId}`">{{ offer.institution }}</router-link>
        <router-link v-else-if="offer.externalInstitutionId" :to="`/institution/externe/${offer.externalInstitutionId}`">{{ offer.institution }}</router-link>
        <template v-else>{{ offer.institution }}</template>
      </p>
      <h2 id="jm-dialog-title" class="jm-dialog__title">{{ offer.title }}</h2>
      <dl class="jm-facts">
        <div><dt>Lieu</dt><dd>{{ offer.place }}</dd></div>
        <div><dt>Taux et durée</dt><dd>{{ offer.rate }}</dd></div>
        <div v-if="offer.startsOn"><dt>Début</dt><dd>{{ longDate(offer.startsOn) }}</dd></div>
        <div><dt>Date limite</dt><dd>{{ offer.deadline ? longDate(offer.deadline) : offer.until }}</dd></div>
      </dl>
      <p v-if="offer.description" class="jm-dialog__text">{{ offer.description }}</p>

      <div class="jm-apply">
        <template v-if="demo">
          <p class="jm-small">Offre d’exemple : la candidature n’est pas disponible.</p>
        </template>
        <template v-else-if="offer.applicationMode === 'email' && offer.contactEmail">
          <a class="jm-btn jm-btn--yellow" :href="`mailto:${offer.contactEmail}?subject=${encodeURIComponent('Candidature : ' + offer.title)}`">Postuler par e-mail</a>
          <span class="jm-small">{{ offer.contactEmail }}</span>
        </template>
        <template v-else-if="offer.applicationMode === 'lien' && offer.applyUrl">
          <a class="jm-btn jm-btn--yellow" :href="offer.applyUrl" target="_blank" rel="noopener noreferrer">Postuler sur le site de l’institution</a>
        </template>
        <template v-else-if="applied">
          <p class="jm-apply__done" role="status">
            Candidature envoyée à l’institution.
            <router-link to="/jobmatching/mon-espace">Suivre mes candidatures</router-link>
          </p>
        </template>
        <template v-else-if="loggedIn">
          <label class="jm-field">
            <span>Un mot pour l’institution (facultatif)</span>
            <textarea v-model="message" rows="3" maxlength="2000" placeholder="Tes disponibilités, ce qui t’intéresse dans ce poste…"></textarea>
          </label>
          <button type="button" class="jm-btn jm-btn--yellow" :disabled="applying" @click="apply">
            {{ applying ? 'Envoi…' : 'Postuler avec mon compte HEdS' }}
          </button>
          <span class="jm-small jm-apply__hint">L’institution reçoit ton nom, ta classe, ton e-mail et ton message.</span>
        </template>
        <template v-else>
          <router-link class="jm-btn jm-btn--yellow" :to="{ path: '/home', query: { redirect: loginRedirect } }">Me connecter pour postuler</router-link>
          <span class="jm-small">Avec ton compte HEdS : la candidature et son suivi restent dans ton espace.</span>
        </template>
        <p v-if="error" class="jm-apply__error" role="alert">{{ error }}</p>
      </div>
    </div>
  </dialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import './jobmatching-theme.css'
import { formatLongDate } from './jobmatchingCatalog'
import { useJobmatchingTheme } from './useJobmatchingTheme'
import { applyToOffer, jobmatchingErrorMessage } from '@/service/jobmatchingService'

const props = defineProps({
  offer: { type: Object, default: null },
  demo: { type: Boolean, default: false },
  applied: { type: Boolean, default: false },
  favorite: { type: Boolean, default: false },
  loggedIn: { type: Boolean, default: false },
})
const emit = defineEmits(['closed', 'applied', 'toggle-favorite'])

const route = useRoute()
const { isDark } = useJobmatchingTheme()
const dialog = ref(null)
const message = ref('')
const applying = ref(false)
const error = ref('')
const dragStart = ref(null)
const dragOffset = ref(0)

const loginRedirect = computed(() => {
  const path = route.path
  return props.offer?.id ? `${path}?offre=${props.offer.id}` : path
})

watch(
  () => props.offer?.id,
  () => {
    message.value = ''
    error.value = ''
  },
)

const longDate = (iso) => formatLongDate(iso)

function open() {
  if (!dialog.value?.open) dialog.value?.showModal?.()
}
function close() {
  dialog.value?.close?.()
}
function onClosed() {
  dragOffset.value = 0
  emit('closed')
}

async function apply() {
  if (!props.offer || applying.value) return
  applying.value = true
  error.value = ''
  try {
    await applyToOffer(props.offer.id, message.value)
    emit('applied', props.offer)
  } catch (applyError) {
    error.value = jobmatchingErrorMessage(applyError)
  } finally {
    applying.value = false
  }
}

// Panneau du bas sur téléphone : il se ferme en le glissant vers le bas depuis la poignée.
function startDrag(event) {
  dragStart.value = event.clientY
  event.currentTarget.setPointerCapture?.(event.pointerId)
}
function moveDrag(event) {
  if (dragStart.value === null) return
  dragOffset.value = Math.max(0, event.clientY - dragStart.value)
}
function endDrag() {
  if (dragStart.value === null) return
  const shouldClose = dragOffset.value > 90
  dragStart.value = null
  dragOffset.value = 0
  if (shouldClose) close()
}

defineExpose({ open, close })
</script>

<style>
.jm.jm-dialog {
  min-height: 0; width: min(640px, calc(100vw - 32px)); max-height: calc(100dvh - 48px); padding: 0; border: 1px solid var(--jm-line);
  border-radius: 28px; background: var(--jm-surface); color: var(--jm-ink); box-shadow: 0 30px 80px rgba(var(--jm-shadow), 0.3);
  overflow-y: auto; overscroll-behavior: contain;
}
.jm-dialog::backdrop { background: rgba(18, 17, 16, 0.55); backdrop-filter: blur(2px); }
.jm-dialog__inner { display: flex; flex-direction: column; gap: 14px; padding: 28px; transition: transform 0.2s ease-out; }
.jm-dialog__grip { display: none; }
.jm-dialog__head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.jm-dialog__head .jm-tags { margin-top: 0; }
.jm-dialog__tools { display: flex; gap: 8px; }
.jm-dialog__close {
  width: 44px; height: 44px; flex: 0 0 44px; border: 1px solid var(--jm-line); border-radius: 999px; background: var(--jm-surface);
  color: var(--jm-ink); display: grid; place-items: center; cursor: pointer; -webkit-tap-highlight-color: transparent;
}
.jm-dialog__fav.is-saved { background: var(--jm-yellow); border-color: var(--jm-yellow); color: var(--jm-on-yellow); }
.jm-dialog__inst { font-size: 14px; color: var(--jm-muted); }
.jm-dialog__inst a { color: inherit; text-underline-offset: 3px; }
.jm-dialog__title { font-family: var(--jm-display); font-weight: 900; font-size: clamp(26px, 4vw, 34px); line-height: 1.05; letter-spacing: -0.02em; }
.jm-dialog__text { font-size: 16px; line-height: 1.6; color: var(--jm-muted); white-space: pre-line; overflow-wrap: anywhere; }
.jm-dialog .jm-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.jm-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 4px 0 0; padding: 16px; background: var(--jm-panel); border-radius: 18px; }
.jm-facts dt { font-size: 12px; font-weight: 700; color: var(--jm-soft); }
.jm-facts dd { margin: 2px 0 0; font-size: 15px; font-weight: 500; }
.jm-apply { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding-top: 6px; border-top: 1px solid var(--jm-line); }
.jm-apply .jm-btn { border: 0; font: inherit; font-weight: 700; cursor: pointer; }
.jm-apply .jm-btn:disabled { opacity: 0.6; cursor: progress; }
.jm-apply__done { padding: 12px 16px; border-radius: 14px; background: var(--jm-panel); font-weight: 500; }
.jm-apply__done a { margin-left: 4px; font-weight: 700; text-underline-offset: 3px; }
.jm-apply__hint { flex-basis: 100%; }
.jm-apply__error { flex-basis: 100%; color: #b3261e; font-weight: 500; }
.jm--dark .jm-apply__error { color: #ffb4ab; }
.jm-field { flex-basis: 100%; display: flex; flex-direction: column; gap: 6px; font-size: 14px; font-weight: 700; color: var(--jm-soft); }
.jm-field textarea {
  width: 100%; box-sizing: border-box; padding: 12px 14px; border: 1px solid var(--jm-line-strong); border-radius: 14px;
  background: var(--jm-bg); color: var(--jm-ink); font: inherit; font-size: 16px; font-weight: 400; resize: vertical;
}
.jm-field textarea:focus-visible { outline: 3px solid var(--jm-yellow); outline-offset: 2px; }

/* Téléphone : panneau du bas, poignée, zone sûre. */
@media (max-width: 640px) {
  .jm.jm-dialog {
    width: 100vw; max-width: 100vw; max-height: 90dvh; margin: auto 0 0; border-radius: 24px 24px 0 0; border-bottom: 0;
  }
  .jm-dialog__inner { padding: 8px 18px calc(22px + env(safe-area-inset-bottom)); }
  .jm-dialog__grip { display: block; position: relative; align-self: center; width: 120px; height: 24px; margin: 2px 0 4px; touch-action: none; cursor: grab; }
  .jm-dialog__grip::before {
    content: ''; position: absolute; left: 50%; top: 50%; width: 44px; height: 5px; border-radius: 999px;
    background: var(--jm-line-strong); transform: translate(-50%, -50%);
  }
  .jm-facts { grid-template-columns: 1fr; }
}

@media (prefers-reduced-motion: reduce) {
  .jm-dialog__inner { transition: none; }
}
</style>
