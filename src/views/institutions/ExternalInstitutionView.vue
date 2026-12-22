<template>
  <Navbar />
  <SocialThreeColumnLayout>
    <template #left>
      <LeftSidebar :hide-gamification="true" />
    </template>

    <div class="xi">
      <router-link to="/institution" class="xi-back">
        <i class="pi pi-arrow-left" aria-hidden="true"></i> Institutions
      </router-link>

      <div v-if="failed" class="xi-card xi-state" role="alert">
        <p class="xi-state__title">Cette institution ne se charge pas</p>
        <p class="xi-muted">Vérifiez votre connexion, puis réessayez.</p>
        <button type="button" class="xi-btn" @click="load">Réessayer</button>
      </div>

      <div v-else-if="missing" class="xi-card xi-state">
        <p class="xi-state__title">Institution introuvable</p>
        <p class="xi-muted">Cette fiche a peut-être été retirée.</p>
        <router-link to="/institution" class="xi-btn">Voir les institutions</router-link>
      </div>

      <template v-else>
        <header class="xi-card xi-head">
          <span class="xi-badge">Non partenaire</span>
          <h1 class="xi-name">
            <template v-if="institution">{{ institution.name }}</template>
            <span v-else class="xi-skeleton" aria-hidden="true"></span>
            <span v-if="!institution" class="xi-sr">Chargement…</span>
          </h1>
          <p v-if="institution && placeLine" class="xi-place">
            <i class="pi pi-map-marker" aria-hidden="true"></i> {{ placeLine }}
          </p>
          <a v-if="website" :href="website" target="_blank" rel="noopener noreferrer" class="xi-link">
            <i class="pi pi-external-link" aria-hidden="true"></i> Site web
          </a>
          <p class="xi-muted xi-note">
            Cette institution n’est pas partenaire de formation pratique de la HEdS : elle ne propose pas de
            stage sur la plateforme. Elle publie des offres d’emploi sur le jobmatching.
          </p>
        </header>

        <section class="xi-card" aria-labelledby="xi-offers-title">
          <h2 id="xi-offers-title" class="xi-title">
            Offres
            <span v-if="offers.length" class="xi-count">{{ offers.length }}</span>
          </h2>
          <p v-if="loading" class="xi-muted" role="status">Chargement des offres…</p>
          <ul v-else-if="offers.length" class="xi-jobs">
            <li v-for="offer in offers" :key="offer.id" class="xi-job">
              <div class="xi-job__main">
                <span class="xi-job__date" :class="{ 'xi-job__date--soon': offer.closingSoon }">Jusqu’au {{ offer.until }}</span>
                <strong class="xi-job__title">{{ offer.title }}</strong>
                <span class="xi-muted">{{ offer.type }} · {{ offer.domain }} · {{ offer.rate }}</span>
              </div>
              <router-link class="xi-job__go" :to="{ path: '/jobmatching', query: { offre: offer.id } }">Voir et postuler</router-link>
            </li>
          </ul>
          <p v-else class="xi-muted">
            Aucune offre ouverte pour le moment.
            <router-link to="/jobmatching">Voir toutes les offres du jobmatching</router-link>
          </p>
        </section>
      </template>
    </div>
  </SocialThreeColumnLayout>
</template>

<script setup>
import { computed, watch } from 'vue'
import Navbar from '@/components/common/utils/Navbar.vue'
import LeftSidebar from '@/components/social/library/LeftSidebar.vue'
import SocialThreeColumnLayout from '@/components/common/layouts/SocialThreeColumnLayout.vue'
import { cantonLabel } from '@/views/jobmatching/jobmatchingCatalog'
import { safeWebsite, useExternalInstitutionPage } from '@/composables/useExternalInstitutionPage'

const props = defineProps({ id: { type: String, required: true } })

const { institution, offers, loading, failed, missing, load } = useExternalInstitutionPage(() => props.id)

const placeLine = computed(() => {
  const value = institution.value
  if (!value) return ''
  const canton = value.canton ? cantonLabel(value.canton) : ''
  return [value.locality, canton].filter(Boolean).join(', ')
})
const website = computed(() => safeWebsite(institution.value?.website))

watch(institution, (value) => {
  if (value?.name) document.title = `${value.name} — HEdS`
})
</script>

<style scoped>
.xi {
  height: 100%;
  overflow-y: auto;
  padding: 1.5rem;
  scrollbar-width: thin;
}
.xi-back {
  display: inline-flex;
  align-items: center;
  gap: .4rem;
  min-height: 2.75rem;
  margin-bottom: .75rem;
  color: var(--text-color-secondary);
  font-weight: 600;
  text-decoration: none;
}
.xi-back:hover { color: var(--text-color); }
.xi-card {
  margin-bottom: 1.25rem;
  padding: 1.5rem 1.75rem;
  border: 1px solid var(--surface-border);
  border-radius: 1rem;
  background: var(--surface-card);
}
.xi-head { display: flex; flex-direction: column; align-items: flex-start; gap: .6rem; }
.xi-badge {
  padding: .2rem .7rem;
  border: 1px solid var(--surface-border);
  border-radius: 999px;
  color: var(--text-color-secondary);
  font-size: .8rem;
  font-weight: 600;
}
.xi-name { margin: 0; color: var(--text-color); font-size: 2rem; line-height: 1.15; overflow-wrap: anywhere; }
.xi-skeleton { display: inline-block; width: 16rem; max-width: 80%; height: 1.6rem; border-radius: .5rem; background: var(--surface-ground); }
.xi-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.xi-place { display: flex; align-items: center; gap: .4rem; margin: 0; color: var(--text-color-secondary); }
.xi-link { display: inline-flex; align-items: center; gap: .4rem; color: var(--text-color); font-weight: 600; }
.xi-note { max-width: 60ch; margin: .25rem 0 0; }
.xi-muted { color: var(--text-color-secondary); font-size: .9rem; line-height: 1.5; }
.xi-title { display: flex; align-items: center; gap: .5rem; margin: 0 0 1rem; color: var(--text-color); font-size: 1.05rem; font-weight: 700; }
.xi-count { padding: .1rem .5rem; border-radius: 999px; background: #f3c300; color: #26231c; font-size: .75rem; }
.xi-jobs { display: flex; flex-direction: column; gap: .75rem; margin: 0; padding: 0; list-style: none; }
.xi-job {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: .75rem;
  padding: 1rem 1.1rem;
  border: 1px solid var(--surface-border);
  border-radius: 1rem;
}
.xi-job__main { display: flex; flex: 1 1 260px; flex-direction: column; gap: .3rem; min-width: 0; }
.xi-job__date {
  align-self: flex-start;
  padding: .2rem .6rem;
  border-radius: 999px;
  background: var(--surface-ground);
  color: var(--text-color-secondary);
  font-size: .75rem;
  font-weight: 600;
}
.xi-job__date--soon { background: #f3c300; color: #26231c; }
.xi-job__title { color: var(--text-color); font-size: 1rem; overflow-wrap: anywhere; }
.xi-job__go, .xi-btn {
  display: inline-flex;
  align-items: center;
  min-height: 2.75rem;
  padding: 0 1.1rem;
  border: 0;
  border-radius: 999px;
  background: #f3c300;
  color: #26231c;
  font: inherit;
  font-size: .85rem;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}
.xi-job__go:hover, .xi-btn:hover { background: #e2b500; }
.xi-job__go:focus-visible, .xi-btn:focus-visible, .xi-back:focus-visible, .xi-link:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: 2px;
}
.xi-state { display: flex; flex-direction: column; align-items: flex-start; gap: .5rem; }
.xi-state__title { margin: 0; color: var(--text-color); font-weight: 700; }
@media (max-width: 640px) {
  .xi { padding: 1rem; }
  .xi-card { padding: 1.25rem; }
  .xi-name { font-size: 1.6rem; }
}
</style>
