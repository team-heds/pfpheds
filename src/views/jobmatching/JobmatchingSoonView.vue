<template>
  <div class="jm" :class="{ 'jm--dark': isDark }">
    <div class="jm-top jm-soon">
      <header class="jm-wrap jm-header">
        <div class="jm-nav">
          <span class="jm-brand">
            <span class="jm-brand__mark" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M5 13l4 4 10-10" /></svg>
            </span>
            <span class="jm-brand__name">jobmatching</span>
            <span class="jm-brand__sub">HEdS · physio</span>
          </span>
          <div class="jm-nav__tools">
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
        </div>
      </header>

      <main class="jm-wrap jm-soon__main">
        <p class="jm-soon__eyebrow">Bientôt disponible</p>
        <h1 class="jm-soon__title">Le jobmatching <span class="jm-highlight">arrive</span>.</h1>
        <p class="jm-soon__lead">
          Les offres d’emploi, remplacements et jobs d’été en physiothérapie des institutions de Suisse romande
          seront réunis ici. La page ouvrira prochainement.
        </p>
        <div class="jm-soon__actions">
          <router-link :to="loggedIn ? '/feed' : '/'" class="jm-btn jm-btn--yellow">Retour à hedsvs</router-link>
          <router-link
            v-if="!loggedIn"
            :to="{ path: '/home', query: { redirect: route.fullPath } }"
            class="jm-btn jm-btn--outline"
          >Se connecter</router-link>
        </div>
      </main>
    </div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useJobmatchingTheme } from './useJobmatchingTheme'
import './jobmatching-fonts.css'
import './jobmatching-theme.css'

defineProps({ loggedIn: { type: Boolean, default: false } })

const route = useRoute()
const { isDark, toggleTheme } = useJobmatchingTheme()

// Page d'attente : pas d'indexation tant que le jobmatching est fermé.
let robots = null
onMounted(() => {
  robots = document.createElement('meta')
  robots.name = 'robots'
  robots.content = 'noindex'
  document.head.appendChild(robots)
})
onBeforeUnmount(() => robots?.remove())
</script>

<style scoped>
.jm-soon { min-height: 100vh; min-height: 100dvh; }
.jm-soon__main {
  padding-top: clamp(64px, 14vh, 140px);
  padding-bottom: 80px;
  max-width: 760px;
  text-align: center;
}
.jm-soon__eyebrow {
  display: inline-block;
  margin-bottom: 18px;
  padding: 6px 14px;
  border: 1px solid var(--jm-line-strong);
  border-radius: 999px;
  font-size: 14px;
  font-weight: 700;
}
.jm-soon__title {
  font-family: var(--jm-display);
  font-weight: 900;
  font-size: clamp(40px, 8vw, 76px);
  line-height: 1;
  letter-spacing: -0.02em;
}
.jm-highlight { background: var(--jm-yellow); border-radius: 0.22em; padding: 0 0.18em; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
.jm-soon__lead {
  margin: 22px auto 0;
  max-width: 560px;
  font-size: clamp(17px, 2.2vw, 20px);
  line-height: 1.5;
  color: var(--jm-soft);
  text-wrap: pretty;
}
.jm-soon__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  margin-top: 34px;
}
.jm-soon__actions .jm-btn { align-self: auto; }
</style>
