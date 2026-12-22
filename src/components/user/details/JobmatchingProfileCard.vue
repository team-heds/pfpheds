<template>
  <section v-if="visible" class="jm-profile" aria-labelledby="jm-profile-title">
    <header class="jm-profile__head">
      <div>
        <h5 id="jm-profile-title" class="jm-profile__title">
          <i class="pi pi-briefcase" aria-hidden="true"></i>
          Mes offres favorites
        </h5>
        <p class="jm-profile__meta">
          <template v-if="summary.loaded.value && (summary.open.value.length || summary.applicationsCount.value)">
            {{ summary.open.value.length }} ouverte{{ summary.open.value.length > 1 ? 's' : '' }}
            · {{ summary.applicationsCount.value }} candidature{{ summary.applicationsCount.value > 1 ? 's' : '' }}
          </template>
          <template v-else>Jobmatching</template>
          <span class="jm-profile__private"> · visible par toi seulement</span>
        </p>
      </div>
      <router-link class="jm-profile__more" to="/jobmatching/mon-espace">Mon espace</router-link>
    </header>

    <p v-if="summary.loading.value && !summary.loaded.value" class="jm-profile__state">
      <i class="pi pi-spin pi-spinner" aria-hidden="true"></i> Chargement…
    </p>
    <p v-else-if="summary.failed.value" class="jm-profile__state">
      Tes favoris n’ont pas pu être chargés.
      <button type="button" class="jm-profile__retry" @click="summary.load()">Réessayer</button>
    </p>

    <ul v-else-if="summary.lines.value.length" class="jm-profile__list">
      <li v-for="line in summary.lines.value" :key="line.id">
        <router-link :to="line.link" class="jm-profile__item">
          <span class="jm-profile__item-main">
            <span class="jm-profile__item-title">{{ line.title }}</span>
            <span class="jm-profile__item-sub">{{ [line.institution, line.place].filter(Boolean).join(' · ') }}</span>
          </span>
          <span v-if="line.deadline" class="jm-profile__deadline" :class="{ 'is-soon': line.soon }">{{ line.deadline }}</span>
        </router-link>
      </li>
    </ul>

    <p v-else-if="summary.loaded.value" class="jm-profile__state">
      Aucune offre ouverte dans tes favoris. Le matching te propose les offres une à une :
      garde celles qui t’intéressent, elles apparaîtront ici.
    </p>

    <footer class="jm-profile__actions">
      <router-link class="jm-profile__btn" to="/jobmatching/matching">
        <i class="pi pi-heart" aria-hidden="true"></i> Lancer le matching
      </router-link>
      <router-link
        v-if="summary.open.value.length > summary.lines.value.length"
        class="jm-profile__link"
        :to="{ path: '/jobmatching/mon-espace', query: { onglet: 'favoris' } }"
      >Voir les {{ summary.open.value.length }} favoris</router-link>
      <router-link v-else class="jm-profile__link" to="/jobmatching">Toutes les offres</router-link>
    </footer>
  </section>
</template>

<script setup>
import { computed, watch } from 'vue'
import { useAuthStore } from '@/stores/authStore'
import { useUserStore } from '@/stores/userStore'
import { canSeeJobmatching } from '@/utils/jobmatchingAudience'
import { useJobmatchingProfileSummary } from '@/views/jobmatching/useJobmatchingProfileSummary'

const props = defineProps({
  /** Profil affiché : le bloc n'apparaît que sur le sien. */
  userId: { type: String, default: null },
})

const authStore = useAuthStore()
const userStore = useUserStore()
const summary = useJobmatchingProfileSummary()

const ownId = computed(() => authStore.user?.id || null)
const visible = computed(() =>
  Boolean(ownId.value && props.userId && props.userId === ownId.value && canSeeJobmatching(userStore.profile)),
)

watch(visible, (show) => {
  if (show && !summary.loaded.value && !summary.loading.value) void summary.load()
}, { immediate: true })
</script>

<style scoped>
.jm-profile {
  margin: 0.5rem 0.5rem 1.5rem;
  padding: 1.25rem 1.5rem;
  background: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-radius: 12px;
}
.jm-profile__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}
.jm-profile__title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
}
.jm-profile__title .pi { color: var(--primary-color); }
.jm-profile__meta {
  margin: 0.35rem 0 0;
  color: var(--text-color-secondary);
  font-size: 0.875rem;
}
.jm-profile__more,
.jm-profile__link {
  color: var(--text-color);
  font-weight: 600;
  text-decoration: underline;
  text-decoration-color: #f3c300;
  text-decoration-thickness: 2px;
  text-underline-offset: 4px;
  white-space: nowrap;
}
.jm-profile__more:hover,
.jm-profile__link:hover { text-decoration-color: currentColor; }
.jm-profile__state {
  margin: 1rem 0 0;
  color: var(--text-color-secondary);
  line-height: 1.5;
}
.jm-profile__retry {
  margin-left: 0.25rem;
  padding: 0;
  border: 0;
  background: none;
  color: var(--text-color);
  font: inherit;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
}
.jm-profile__list {
  margin: 1rem 0 0;
  padding: 0;
  list-style: none;
}
.jm-profile__list li + li { border-top: 1px solid var(--surface-border); }
.jm-profile__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  min-height: 44px;
  padding: 0.75rem 0.25rem;
  color: var(--text-color);
  text-decoration: none;
  border-radius: 8px;
}
.jm-profile__item:hover { background: var(--surface-hover); }
.jm-profile__item:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
.jm-profile__item-main {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}
.jm-profile__item-title {
  font-weight: 600;
  overflow-wrap: anywhere;
}
.jm-profile__item-sub {
  color: var(--text-color-secondary);
  font-size: 0.875rem;
}
.jm-profile__deadline {
  flex: none;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  background: var(--surface-ground);
  color: var(--text-color-secondary);
  font-size: 0.8125rem;
  white-space: nowrap;
}
.jm-profile__deadline.is-soon {
  background: color-mix(in srgb, #f3c300 22%, transparent);
  color: var(--text-color);
  font-weight: 600;
}
.jm-profile__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.25rem;
  margin-top: 1.25rem;
}
.jm-profile__btn {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 44px;
  padding: 0 1.25rem;
  border-radius: 999px;
  background: #f3c300;
  color: #1f1f1f;
  font-weight: 700;
  text-decoration: none;
}
.jm-profile__btn:hover { filter: brightness(0.96); }
.jm-profile__btn:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
@media (max-width: 575px) {
  .jm-profile { padding: 1rem; }
  .jm-profile__head { flex-direction: column; gap: 0.5rem; }
  .jm-profile__item { flex-direction: column; align-items: flex-start; gap: 0.4rem; }
}
</style>
