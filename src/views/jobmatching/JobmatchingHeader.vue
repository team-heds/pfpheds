<template>
  <header class="jm-wrap jm-header">
    <div class="jm-nav">
      <router-link to="/jobmatching" class="jm-brand">
        <span class="jm-brand__mark" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M5 13l4 4 10-10" /></svg>
        </span>
        <span class="jm-brand__name">jobmatching</span>
        <span class="jm-brand__sub">HEdS · physio</span>
      </router-link>
      <div class="jm-nav__tools">
        <router-link v-if="loggedIn" to="/feed" class="jm-nav__platform" aria-label="Retour à hedsvs">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
          <span><span class="jm-nav__platform-long">Retour à </span>hedsvs</span>
        </router-link>
        <router-link v-else :to="{ path: '/home', query: { redirect: route.fullPath } }" class="jm-nav__platform">Se connecter</router-link>
        <button
          type="button"
          class="jm-theme"
          :aria-label="isDark ? 'Passer en mode clair' : 'Passer en mode sombre'"
          :aria-pressed="isDark ? 'true' : 'false'"
          @click="toggleTheme"
        >
          <svg v-if="isDark" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M4.5 12h-2M21.5 12h-2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" /></svg>
          <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>
        </button>
      </div>
      <nav class="jm-nav__links" aria-label="Navigation principale">
        <a :href="`${base}#offres`">Offres</a>
        <a :href="`${base}#domaines`">Domaines</a>
        <router-link to="/jobmatching/matching">Matching</router-link>
        <a :href="`${base}#publier`">Institutions</a>
        <router-link v-if="loggedIn" to="/jobmatching/mon-espace">Mon espace</router-link>
        <router-link
          to="/jobmatching/publier"
          class="jm-btn jm-btn--yellow jm-btn--sm"
          :class="{ 'jm-nav__publish--guest-only': loggedIn }"
        >Publier une offre</router-link>
      </nav>
    </div>
  </header>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useJobmatchingTheme } from './useJobmatchingTheme'
import { useJobmatchingChoices } from './useJobmatchingChoices'

const route = useRoute()
const { userId } = useJobmatchingChoices()
const loggedIn = computed(() => Boolean(userId.value))
const { isDark, toggleTheme } = useJobmatchingTheme()
// Sur la homepage, les ancres restent sur la page ; ailleurs elles y ramènent.
const base = computed(() => (route.path === '/jobmatching' ? '' : '/jobmatching'))
</script>
