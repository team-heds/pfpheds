<template>
  <article class="m-xi">
    <div v-if="!allowed" class="m-state">
      <span class="m-state__icon" aria-hidden="true"><MIcon name="building" /></span>
      <p class="m-state__title">Bientôt disponible</p>
      <p class="m-state__text">Les fiches des institutions non partenaires arrivent avec le jobmatching.</p>
    </div>

    <div v-else-if="failed" class="m-state" role="alert">
      <span class="m-state__icon" aria-hidden="true"><MIcon name="alert" /></span>
      <p class="m-state__title">Cette institution ne se charge pas</p>
      <p class="m-state__text">Vérifie ta connexion, puis réessaie.</p>
      <button type="button" class="m-ghost-button" @click="load">Réessayer</button>
    </div>

    <div v-else-if="missing" class="m-state">
      <span class="m-state__icon" aria-hidden="true"><MIcon name="search" /></span>
      <p class="m-state__title">Institution introuvable</p>
      <p class="m-state__text">Cette fiche a peut-être été retirée.</p>
    </div>

    <template v-else>
      <header class="m-xi__head">
        <span class="m-xi__badge">Non partenaire</span>
        <h1 class="m-xi__name">
          <template v-if="institution">{{ institution.name }}</template>
          <span v-else class="m-skeleton m-xi__name-skeleton" aria-hidden="true"></span>
        </h1>
        <p v-if="placeLine" class="m-xi__place">
          <MIcon name="pin" />
          <span>{{ placeLine }}</span>
        </p>
      </header>

      <a v-if="website" :href="website" target="_blank" rel="noopener noreferrer" class="m-ghost-button m-xi__action">
        <MIcon name="globe" />
        Site web
      </a>

      <p class="m-xi__note">
        Pas partenaire de formation pratique de la HEdS : aucun stage sur la plateforme. Elle publie des offres
        d’emploi sur le jobmatching.
      </p>

      <section class="m-xi__card" aria-labelledby="m-xi-offers">
        <h2 id="m-xi-offers" class="m-xi__title">Offres<span v-if="offers.length"> · {{ offers.length }}</span></h2>
        <p v-if="loading" class="m-xi__muted" role="status">Chargement des offres…</p>
        <ul v-else-if="offers.length" class="m-xi__jobs">
          <li v-for="offer in offers" :key="offer.id">
            <router-link class="m-xi__job" :to="{ path: '/jobmatching', query: { offre: offer.id } }">
              <span class="m-xi__date" :class="{ 'is-soon': offer.closingSoon }">Jusqu’au {{ offer.until }}</span>
              <span class="m-xi__job-title">{{ offer.title }}</span>
              <span class="m-xi__muted">{{ offer.type }} · {{ offer.domain }}</span>
            </router-link>
          </li>
        </ul>
        <p v-else class="m-xi__muted">Aucune offre ouverte pour le moment.</p>
      </section>
    </template>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import MIcon from '@/mobile/ui/MIcon.vue'
import { canAccessJobmatching } from '@/config/jobmatchingAccess'
import { useUserStore } from '@/stores/userStore'
import { cantonLabel } from '@/views/jobmatching/jobmatchingCatalog'
import { safeWebsite, useExternalInstitutionPage } from '@/composables/useExternalInstitutionPage'

const route = useRoute()
const userStore = useUserStore()
const institutionId = String(route.params.id || '')
// Jobmatching fermé : rien n'est chargé hors administration.
const allowed = computed(() => canAccessJobmatching(userStore.profile))
const { institution, offers, loading, failed, missing, load } = useExternalInstitutionPage(() => (allowed.value ? institutionId : ''))

const placeLine = computed(() => {
  const value = institution.value
  if (!value) return ''
  return [value.locality, value.canton ? cantonLabel(value.canton) : ''].filter(Boolean).join(', ')
})
const website = computed(() => safeWebsite(institution.value?.website))
</script>

<style scoped>
.m-xi {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 16px calc(28px + env(safe-area-inset-bottom));
}
.m-xi__head { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
.m-xi__badge {
  padding: 3px 10px;
  border-radius: 99px;
  background: var(--m-surface);
  color: var(--m-fg);
  font-size: 0.75rem;
  font-weight: 600;
}
.m-xi__name { margin: 0; font-size: 1.375rem; font-weight: 600; line-height: 1.25; overflow-wrap: anywhere; }
.m-xi__name-skeleton { display: block; width: 70%; height: 1.4rem; }
.m-xi__place { display: flex; align-items: flex-start; gap: 6px; margin: 0; color: var(--m-muted); font-size: 0.875rem; }
.m-xi__action { align-self: flex-start; min-height: 44px; }
.m-xi__note { margin: 0; color: var(--m-muted); font-size: 0.875rem; line-height: 1.45; }
.m-xi__card { padding: 14px; border-radius: 18px; background: var(--m-surface); }
.m-xi__title { margin: 0 0 10px; font-size: 0.9375rem; font-weight: 600; }
.m-xi__muted { margin: 0; color: var(--m-muted); font-size: 0.8125rem; }
.m-xi__jobs { display: flex; flex-direction: column; gap: 8px; margin: 0; padding: 0; list-style: none; }
.m-xi__job {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-height: 44px;
  padding: 12px;
  border-radius: 14px;
  background: var(--m-raised);
  color: var(--m-fg);
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
}
.m-xi__job:active { opacity: 0.7; }
.m-xi__date {
  align-self: flex-start;
  padding: 2px 8px;
  border-radius: 99px;
  background: var(--m-surface);
  color: var(--m-muted);
  font-size: 0.6875rem;
  font-weight: 600;
}
.m-xi__date.is-soon { background: #f3c300; color: #26231c; }
.m-xi__job-title { font-weight: 600; overflow-wrap: anywhere; }
</style>
