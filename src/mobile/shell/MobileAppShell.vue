<template>
  <div ref="rootRef" class="m-shell" :class="{ 'm-shell--light': lightTheme, 'm-shell--with-tabs': chrome }">
    <MobileHeader
      v-if="chrome && showHeader"
      :title="title"
      :can-go-back="canGoBack"
      :heading="Boolean(nativeScreen) || (!store.pageHeading && !NATIVE_PAGES[route.name] && Boolean(route.meta?.title))"
      :actions="headerActions"
      @back="goBack"
      @action="onHeaderAction"
    />

    <div class="m-shell__views">
      <!-- Onglets conçus pour le téléphone : montés à la première visite, puis gardés. -->
      <Transition
        v-for="tab in nativeTabs"
        :key="tab.key"
        :name="pageTransition"
        @before-leave="markLeaving"
        @before-enter="unmarkLeaving"
      >
        <component :is="tab.component" v-if="visited.has(tab.key)" v-show="nativeScreen === tab.key" :active="nativeScreen === tab.key" />
      </Transition>

      <router-view v-slot="{ Component, route: viewRoute }">
        <Transition :name="pageTransition" @before-leave="markLeaving" @before-enter="unmarkLeaving">
          <KeepAlive :max="8">
            <MobilePage
              v-if="!nativeScreen && Component"
              :key="pageKey(viewRoute.fullPath)"
              :component="NATIVE_PAGES[viewRoute.name]?.component || Component"
              :bare="!chrome || Boolean(NATIVE_PAGES[viewRoute.name])"
            />
          </KeepAlive>
        </Transition>
      </router-view>
    </div>

    <MobileTabBar
      v-if="chrome"
      :tabs="tabs"
      :active="store.activeTab"
      :avatar-url="stories.ownAvatarUrl"
      :hidden="tabBarHidden"
      @select="selectTab"
      @reveal="store.setBarsHidden(false)"
    />

    <TransitionGroup name="m-overlay" tag="div" class="m-shell__overlays" :duration="300">
      <component
        :is="overlay.definition.component"
        v-for="overlay in overlays"
        :key="overlay.id"
        v-bind="{ ...overlay.definition.props, ...overlay.props }"
        @close="closeOverlay"
      />
    </TransitionGroup>
  </div>
</template>

<script setup>
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import MobileHeader from '@/mobile/shell/MobileHeader.vue'
import MobileTabBar from '@/mobile/shell/MobileTabBar.vue'
import MobilePage from '@/mobile/shell/MobilePage.vue'
import { useMobileShellStore } from '@/mobile/shell/mobileShellStore'
import { useMobileNotificationsStore } from '@/mobile/home/mobileNotificationsStore'
import { useMobileStoriesStore } from '@/mobile/home/mobileStoriesStore'
import { useMobileInstitutionsStore } from '@/mobile/institutions/mobileInstitutionsStore'
import { MOBILE_SHELL_KEY } from '@/mobile/shell/useMobileShell'
import { OVERLAYS, canRestoreOverlay } from '@/mobile/shell/overlayRegistry'
import { buildTabs, pageKey } from '@/mobile/shell/tabs'
import { useKeyboardInset } from '@/mobile/shell/useKeyboardInset'
import { useEdgeSwipeBack } from '@/mobile/shell/useEdgeSwipeBack'
import { currentScheme } from '@/theme/themeService'
import { useDialogsAsSheets } from '@/mobile/shell/useDialogsAsSheets'
import '@/mobile/shell/mobileDialogs.css'
import '@/mobile/shell/mobileToasts.css'

// Chaque onglet n'est téléchargé qu'à sa première ouverture : le démarrage
// ne charge que la coque et l'onglet affiché.
const HomeTab = defineAsyncComponent(() => import('@/mobile/home/HomeTab.vue').then((module) => module.default))
const InstitutionsTab = defineAsyncComponent(() => import('@/mobile/institutions/InstitutionsTab.vue').then((module) => module.default))
const MapTab = defineAsyncComponent(() => import('@/mobile/map/MapTab.vue').then((module) => module.default))
const SearchTab = defineAsyncComponent(() => import('@/mobile/search/SearchTab.vue').then((module) => module.default))
const ProfileTab = defineAsyncComponent(() => import('@/mobile/profile/ProfileTab.vue').then((module) => module.default))
const InstitutionDetailScreen = defineAsyncComponent(() => import('@/mobile/institutions/InstitutionDetailScreen.vue').then((module) => module.default))
const ExternalInstitutionScreen = defineAsyncComponent(() => import('@/mobile/institutions/ExternalInstitutionScreen.vue').then((module) => module.default))
const MobileChallengesScreen = defineAsyncComponent(() => import('@/mobile/challenges/MobileChallengesScreen.vue').then((module) => module.default))
const MobileHousesRankingScreen = defineAsyncComponent(() => import('@/mobile/houses/MobileHousesRankingScreen.vue').then((module) => module.default))
const MobileHouseScreen = defineAsyncComponent(() => import('@/mobile/houses/MobileHouseScreen.vue').then((module) => module.default))

// Écrans conçus pour le téléphone, par nom de route. Une adresse absente de
// ces tables affiche la page existante dans le cadre de la coque.
// Onglets (gardés en mémoire) :
const NATIVE_SCREENS = { FeedView: 'home', Institution: 'institutions', Map: 'map', MobileSearchView: 'search' }
const nativeTabs = [
  { key: 'home', component: HomeTab },
  { key: 'institutions', component: InstitutionsTab },
  { key: 'search', component: SearchTab },
  { key: 'profile', component: ProfileTab },
  // La carte occupe tout l'écran : pas d'en-tête, ses commandes flottent dessus.
  { key: 'map', component: MapTab, header: false },
]
// Écrans empilés qui remplacent une page existante (titre fixe dans l'en-tête,
// le nom de la page étant affiché dans l'écran lui-même) :
const NATIVE_PAGES = {
  InstitutionView: { component: InstitutionDetailScreen, title: 'Institution' },
  ExternalInstitutionView: { component: ExternalInstitutionScreen, title: 'Institution' },
  ChallengesPage: { component: MobileChallengesScreen, title: 'Défis du moment' },
  HousesRankingPage: { component: MobileHousesRankingScreen, title: 'Classement des maisons' },
  HouseStatsPage: { component: MobileHouseScreen, title: 'Maison' },
}

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const store = useMobileShellStore()
const notifications = useMobileNotificationsStore()
const stories = useMobileStoriesStore()
const institutionsView = useMobileInstitutionsStore()
const rootRef = ref(null)

useKeyboardInset(rootRef, undefined, (open) => store.setKeyboardOpen(open))

const userId = computed(() => {
  const id = authStore.user?.id
  return id && id !== 'guest-user' ? id : null
})
const tabs = computed(() => buildTabs(userId.value))
const nativeScreen = computed(() => {
  // Seul son propre profil a l'écran mobile ; celui d'une autre personne garde la page existante.
  if (route.name === 'Profile') return userId.value && route.params.id === userId.value ? 'profile' : null
  return NATIVE_SCREENS[route.name] || null
})
const chrome = computed(() => route.meta?.mobileChrome !== 'none')
const canGoBack = computed(() => store.canGoBack)
// Barre d'onglets cachée : tâche plein écran (route ou écran qui le déclare),
// clavier ouvert, ou défilement vers le bas dans une longue liste. Jamais sur la carte.
const tabBarHidden = computed(() => {
  if (route.meta?.mobileImmersive) return true
  if (store.immersiveCount > 0 || store.keyboardOpen) return true
  return store.barsHidden && nativeScreen.value !== 'map'
})
const showHeader = computed(() => nativeTabs.find((tab) => tab.key === nativeScreen.value)?.header !== false)

// Un onglet mobile reste monté une fois visité : on y revient sans rechargement.
const visited = ref(new Set())
watch(nativeScreen, (screen) => {
  if (screen && !visited.value.has(screen)) visited.value = new Set([...visited.value, screen])
}, { immediate: true })

const overlays = computed(() => store.overlays
  .map((overlay) => ({ ...overlay, definition: OVERLAYS[overlay.name] }))
  .filter((overlay) => overlay.definition))

const pageTransition = computed(() => {
  if (store.direction === 'forward') return 'm-page-forward'
  if (store.direction === 'back') return 'm-page-back'
  return 'm-page-fade'
})

// Pendant le glissement, l'écran qui s'en va reste un instant dans la page :
// on le retire de la lecture d'écran et du service qui cherche le titre de la
// page, sinon c'est l'ancien titre qui serait annoncé.
const markLeaving = (el) => {
  el.setAttribute?.('aria-hidden', 'true')
  el.setAttribute?.('inert', '')
}
const unmarkLeaving = (el) => {
  el.removeAttribute?.('aria-hidden')
  el.removeAttribute?.('inert')
}

// Anciennes pages remplacées par une vue mobile : on y renvoie.
const MOBILE_REDIRECTS = {
  DocumentsPFP: () => {
    institutionsView.view = 'documents'
    return '/institution'
  },
}
watch(() => route.name, (name) => {
  const redirect = MOBILE_REDIRECTS[name]
  if (redirect) router.replace(redirect())
}, { immediate: true })

// --- Synchronisation avec le routeur -------------------------------------
watch(userId, (id) => {
  store.setUser(id)
  // Photo de profil de l'onglet Profil.
  if (id) void stories.loadOwnAvatar(id)
}, { immediate: true })
watch(
  () => [route.fullPath, userId.value],
  () => {
    const { redirect } = store.syncRoute(route, { canRestore: canRestoreOverlay })
    if (redirect) router.replace(redirect)
  },
  { immediate: true },
)

// Le routeur note l'adresse précédente dans l'historique : si c'est bien celle
// qu'on veut retrouver, on recule (le retour du téléphone fait pareil) ;
// sinon on remplace l'adresse, pour ne pas sortir de l'onglet.
function navigateBackTo(target) {
  if (window.history.state?.back === target) router.back()
  else router.replace(target)
}

function openOverlay(name, props = {}) {
  if (!OVERLAYS[name]) return
  const { id, hash } = store.openOverlay(name, props)
  router.push({ path: route.path, query: route.query, hash })
    .then((failure) => { if (failure) store.dropOverlay(id) })
    .catch(() => store.dropOverlay(id))
}

function closeOverlay() {
  if (store.overlays.length) navigateBackTo(store.overlayParent())
}

function goBack() {
  if (store.overlays.length) return closeOverlay()
  const target = store.backTarget()
  if (target) navigateBackTo(target)
}

function selectTab(key) {
  const target = store.tabTarget(key)
  if (target) router.push(target)
}

provide(MOBILE_SHELL_KEY, { open: openOverlay, close: closeOverlay, goBack })

// Fenêtres des pages existantes : panneaux du bas, fermés par le retour du téléphone.
useDialogsAsSheets({ open: openOverlay, close: closeOverlay, overlayNames: () => store.overlayNames })

// --- Retour par glissement depuis le bord gauche (application installée sur iPhone)
// Sur un panneau du bas, le geste ne fait rien : on le ferme en le glissant vers le bas.
const topOverlayScreen = () => {
  const layers = rootRef.value?.querySelectorAll('.m-shell__overlays > *')
  const top = layers?.[layers.length - 1]
  return top?.matches?.('.m-screen:not(.m-screen--modal)') ? top : null
}
const currentPageElement = () => [...(rootRef.value?.querySelectorAll('.m-shell__views > .m-page') || [])]
  .find((el) => !el.hasAttribute('aria-hidden') && el.style.display !== 'none') || null
useEdgeSwipeBack(rootRef, {
  enabled: () => (store.overlays.length ? Boolean(topOverlayScreen()) : store.canGoBack && !nativeScreen.value),
  target: () => (store.overlays.length ? topOverlayScreen() : currentPageElement()),
  onBack: goBack,
})

// --- En-tête ---------------------------------------------------------------
// Les pages existantes annoncent leur titre dans l'onglet du navigateur une
// fois affichées : on le reprend dans l'en-tête.
const liveTitle = ref('')
let titleObserver = null
const readDocumentTitle = () => {
  const value = document.title.replace(/\s+—\s+HEdS$/, '').trim()
  liveTitle.value = /^(Plateforme|HEdS)?$/.test(value) ? '' : value
}
watch(() => route.path, () => {
  liveTitle.value = ''
  store.pageHeading = ''
})

const title = computed(() => {
  const tab = tabs.value.find((item) => item.key === store.activeTab)
  // Le nom de l'onglet n'est le titre que sur la page racine de cet onglet.
  if (nativeScreen.value || route.path === tab?.root) return tab?.label || 'HEdS'
  return NATIVE_PAGES[route.name]?.title || route.meta?.title || liveTitle.value || store.pageHeading || 'HEdS'
})

const headerActions = computed(() => {
  if (nativeScreen.value === 'home') {
    return [
      { key: 'compose', icon: 'plus', label: 'Créer une publication', side: 'start' },
      { key: 'notifications', icon: 'bell', label: 'Notifications', badge: notifications.hasUnread },
    ]
  }
  if (store.canGoBack) return []
  if (store.activeTab === 'profile') return [{ key: 'settings', icon: 'settings', label: 'Réglages' }]
  return []
})

function onHeaderAction(key) {
  if (key === 'compose') openOverlay('publier')
  else if (key === 'notifications') openOverlay('notifications')
  else if (key === 'settings') openOverlay('reglages')
}

// --- Thème -----------------------------------------------------------------
// Thème affiché (service unique) : ajuste les couleurs d'accent du texte.
const lightTheme = ref(false)
const detectTheme = () => {
  lightTheme.value = currentScheme() === 'light'
}
watch(() => route.fullPath, detectTheme)
window.addEventListener('heds:theme-change', detectTheme)

onMounted(() => {
  detectTheme()
  readDocumentTitle()
  const titleElement = document.querySelector('title')
  if (titleElement && window.MutationObserver) {
    titleObserver = new MutationObserver(readDocumentTitle)
    titleObserver.observe(titleElement, { childList: true, characterData: true, subtree: true })
  }
})
onBeforeUnmount(() => {
  titleObserver?.disconnect()
  window.removeEventListener('heds:theme-change', detectTheme)
})
</script>

<style>
/* Styles de la coque : non « scoped » car ils habillent aussi les pages
   existantes affichées dans son cadre. Tout est limité à .m-shell. */
.m-shell {
  --m-bg: var(--surface-ground, #0b213f);
  --m-surface: var(--surface-card, #071426);
  --m-raised: rgba(127, 140, 160, 0.16);
  --m-line: var(--surface-border, rgba(255, 255, 255, 0.1));
  --m-fg: var(--text-color, #f2f5fa);
  --m-muted: var(--text-color-secondary, #93a4bd);
  --m-accent: #f3c300;
  --m-on-accent: #172033;
  --m-accent-text: #f3c300;
  --m-like: #ff4d6d;
  --m-ok: #34d399;
  --m-danger: #f87171;
  --m-radius: 16px;

  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  overscroll-behavior: none;
  background: var(--m-bg);
  color: var(--m-fg);
  font-family: var(--font-family, 'Poppins', system-ui, sans-serif);
  -webkit-tap-highlight-color: transparent;
}
.m-shell--light {
  --m-accent-text: #775f00;
  --m-like: #e11d48;
  --m-ok: #15803d;
  --m-danger: #dc2626;
}
.m-shell__views {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}
/* La barre d'onglets passe par-dessus le bas des écrans (elle peut s'y cacher) :
   chaque zone qui défile garde en bas la place de la barre, cachée ou non,
   pour que le contenu ne saute pas. */
.m-shell {
  --m-safe-bottom: env(safe-area-inset-bottom, 0px);
  --m-tabbar-space: 0px;
}
.m-shell--with-tabs {
  --m-tabbar-space: calc(var(--m-tabbar-height, 60px) + var(--m-safe-bottom));
}
.m-shell__overlays {
  display: contents;
}

/* Bouton rond de 44 px : cible tactile minimale. */
.m-shell .m-icon-button {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
  color: inherit;
  cursor: pointer;
  touch-action: manipulation;
}
.m-shell .m-icon-button:active {
  background: var(--m-raised);
}
.m-shell .m-icon-button:focus-visible {
  outline: 2px solid var(--m-accent-text);
  outline-offset: -2px;
}
.m-shell .m-icon-button:disabled {
  opacity: 0.45;
}

/* Éléments communs aux écrans mobiles. */
.m-shell .m-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.m-shell .m-cta,
.m-shell .m-ghost-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 48px;
  padding: 0 18px;
  border-radius: 14px;
  font: inherit;
  font-size: 0.9375rem;
  font-weight: 600;
  cursor: pointer;
  touch-action: manipulation;
}
.m-shell .m-cta {
  width: 100%;
  border: 0;
  background: var(--m-accent);
  color: var(--m-on-accent);
}
.m-shell .m-cta:disabled {
  opacity: 0.5;
  cursor: default;
}
.m-shell .m-ghost-button {
  border: 1px solid var(--m-line);
  background: none;
  color: var(--m-fg);
  font-weight: 500;
}
.m-shell .m-cta:focus-visible,
.m-shell .m-ghost-button:focus-visible {
  outline: 2px solid var(--m-accent-text);
  outline-offset: 2px;
}
.m-shell .m-cta:active:not(:disabled),
.m-shell .m-ghost-button:active {
  transform: scale(0.98);
}
.m-shell .m-spinner {
  display: inline-block;
  width: 18px;
  height: 18px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: m-shell-spin 0.7s linear infinite;
}
@keyframes m-shell-spin {
  to { transform: rotate(360deg); }
}
.m-shell .m-skeleton {
  background: linear-gradient(90deg, var(--m-raised) 25%, rgba(127, 140, 160, 0.28) 37%, var(--m-raised) 63%);
  background-size: 400% 100%;
  animation: m-shell-shimmer 1.4s ease infinite;
}
@keyframes m-shell-shimmer {
  0% { background-position: 100% 50%; }
  100% { background-position: 0 50%; }
}
.m-shell .m-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 40px 16px;
  text-align: center;
}
.m-shell .m-state__icon {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  margin-bottom: 4px;
  border-radius: 50%;
  background: var(--m-surface);
  color: var(--m-accent-text);
}
.m-shell .m-state__title {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}
.m-shell .m-state__text {
  margin: 0 0 8px;
  max-width: 28ch;
  font-size: 0.875rem;
  color: var(--m-muted);
}
.m-shell .m-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--m-accent) 40%, transparent);
  border-radius: 12px;
  background: rgba(243, 195, 0, 0.1);
  font-size: 0.8125rem;
  line-height: 1.4;
}
.m-shell .m-banner__action {
  flex-shrink: 0;
  min-height: 44px;
  padding: 0 8px;
  border: 0;
  background: none;
  color: var(--m-accent-text);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
@media (prefers-reduced-motion: reduce) {
  .m-shell .m-skeleton,
  .m-shell .m-spinner {
    animation-duration: 3s;
  }
}

/* Ligne d'action : pictogramme, libellé et détail, flèche. */
.m-shell .m-row-link {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 60px;
  padding: 10px 12px;
  border: 0;
  border-radius: 16px;
  background: var(--m-surface);
  color: var(--m-fg);
  font: inherit;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  touch-action: manipulation;
}
.m-shell .m-row-link:active {
  background: var(--m-raised);
}
.m-shell .m-row-link:focus-visible {
  outline: 2px solid var(--m-accent-text);
  outline-offset: 2px;
}
.m-shell .m-row-link > .m-icon:last-child {
  width: 18px;
  height: 18px;
  color: var(--m-muted);
}
.m-shell .m-row-link__icon {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: var(--m-raised);
  color: var(--m-accent-text);
}
.m-shell .m-fiche .m-row-link__icon {
  background: var(--m-surface);
}
.m-shell .m-row-link__text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  font-size: 0.9375rem;
  font-weight: 500;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.m-shell .m-row-link__text small {
  color: var(--m-muted);
  font-size: 0.8125rem;
  font-weight: 400;
}

/* Pas de zoom d'iOS à la saisie : 16 px au minimum dans tous les champs. */
.m-shell input:not([type='checkbox']):not([type='radio']):not([type='range']),
.m-shell select,
.m-shell textarea,
.m-shell [contenteditable='true'],
.m-shell .ProseMirror {
  font-size: max(16px, 1rem);
}

/* Pages existantes : la navigation d'ordinateur n'a pas sa place dans la coque. */
.m-shell .navbar-shell,
.m-shell .mobile-bottom-nav,
.m-shell .header-bar-mobile {
  display: none !important;
}
.m-shell .m-page > * {
  max-width: 100%;
}
/* Pages existantes dans l'application : 44 px de zone tactile, y compris dans les fenêtres. */
html.m-app :is(.m-page select, .p-dropdown, .p-paginator-page, .p-paginator-first, .p-paginator-prev, .p-paginator-next, .p-paginator-last, .p-message-close, .p-toast-icon-close, .p-dialog-header-icon) {
  min-block-size: 44px;
}
html.m-app :is(.p-button-icon-only, .p-paginator-page, .p-paginator-first, .p-paginator-prev, .p-paginator-next, .p-paginator-last, .p-message-close, .p-toast-icon-close, .p-dialog-header-icon) {
  min-inline-size: 44px;
}
.m-shell .m-page .toggle-container input[type='checkbox'] {
  position: relative;
  flex: none;
  width: 44px;
  height: 44px;
  margin: 0 4px 0 -10px;
  appearance: none;
  -webkit-appearance: none;
  background: none;
  cursor: pointer;
}
.m-shell .m-page .toggle-container input[type='checkbox']::before {
  content: '';
  position: absolute;
  inset: 11px;
  border: 2px solid var(--text-color-secondary);
  border-radius: 6px;
}
.m-shell .m-page .toggle-container input[type='checkbox']:checked::before {
  border-color: var(--primary-color);
  background: var(--primary-color);
}
.m-shell .m-page .toggle-container input[type='checkbox']:checked::after {
  content: '';
  position: absolute;
  top: 14px;
  left: 18px;
  width: 7px;
  height: 13px;
  border: solid var(--primary-color-text);
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}
.m-shell .m-page .toggle-container input[type='checkbox']:focus-visible {
  border-radius: 8px;
  outline: 2px solid var(--primary-color);
  outline-offset: -2px;
}
/* Modules de gamification ouverts en écran empilé : l'en-tête de la coque porte
   déjà le titre et le retour. Le titre de la page reste lisible par les lecteurs
   d'écran (et sert au titre de l'en-tête), sa seconde flèche de retour disparaît. */
.m-shell .m-page .game-header {
  position: relative;
  margin-top: 0 !important;
  padding-top: 0 !important;
}
.m-shell .m-page .game-header {
  grid-template-columns: minmax(0, 1fr) !important;
}
.m-shell .m-page .game-header__identity {
  grid-column: 1 !important;
}
.m-shell .m-page .game-header__description {
  display: block !important;
  overflow: visible !important;
}
.m-shell .m-page .game-header__back {
  display: none !important;
}
.m-shell .m-page .game-header h1 {
  position: absolute !important;
  width: 1px !important;
  height: 1px !important;
  margin: -1px !important;
  padding: 0 !important;
  overflow: hidden !important;
  clip: rect(0, 0, 0, 0) !important;
  white-space: nowrap !important;
}

/* Pages existantes : titres de section à la taille d'une application (certains
   montaient à 32 px, plus gros que le titre de l'en-tête). */
.m-shell .m-page:not(.m-page--bare) h2 {
  font-size: 1.25rem !important;
  line-height: 1.3 !important;
  letter-spacing: 0 !important;
}
.m-shell .m-page:not(.m-page--bare) h3 {
  font-size: 1.0625rem !important;
  line-height: 1.35 !important;
  letter-spacing: 0 !important;
}
/* Pas de texte sélectionné ni de menu d'aperçu au toucher long sur les boutons. */
.m-shell button,
.m-shell [role='button'],
.m-shell [role='tab'] {
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
}

/* Transitions entre écrans d'un même onglet (glissement) ou entre onglets (fondu). */
.m-page-forward-enter-active,
.m-page-forward-leave-active,
.m-page-back-enter-active,
.m-page-back-leave-active {
  transition: transform 280ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 280ms ease;
}
.m-page-forward-enter-from,
.m-page-back-leave-to {
  transform: translateX(100%);
}
.m-page-forward-leave-to,
.m-page-back-enter-from {
  transform: translateX(-24%);
  opacity: 0.4;
}
.m-page-back-leave-active,
.m-page-forward-enter-active {
  z-index: 2;
}
.m-page-fade-enter-active {
  transition: opacity 140ms ease;
}
.m-page-fade-enter-from {
  opacity: 0;
}
.m-page-fade-leave-active {
  display: none;
}
@media (prefers-reduced-motion: reduce) {
  .m-page-forward-enter-active,
  .m-page-forward-leave-active,
  .m-page-back-enter-active,
  .m-page-back-leave-active,
  .m-page-fade-enter-active {
    transition: none;
  }
}
</style>
