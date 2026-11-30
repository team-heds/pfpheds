<!-- src/App.vue -->
<template>
  <div class="app-shell" :class="{ 'app-shell--immersive': isImmersiveRoute, 'app-shell--mobile-app': mobileAppActive }">
    <a class="skip-link" href="#main-content">Aller au contenu principal</a>
    <!-- Cercles de fond -->
    <div v-if="!isImmersiveRoute" class="background-container">
      <div class="bg-circle_jaune"></div>
      <div class="bg-circle_violet"></div>
    </div>


    <!-- Layout de l'application -->
    <div id="main-content" class="content" :class="{ 'content--mobile-app': mobileAppActive }" tabindex="-1">
      <Toast />
      <ConfirmDialog />
      <!-- Téléphone, connecté : application mobile (coque et onglets).
           Sinon : les pages habituelles, inchangées. -->
      <!-- Démarrage sans réseau : un seul écran, sans page vide derrière. -->
      <AutoPageHeading v-if="!mobileAppActive && !startupOffline" />
      <OfflineScreen v-if="startupOffline" />
      <MobileAppShell v-else-if="mobileAppActive" />
      <router-view v-else />
      <PageLoadFallback v-if="!mobileAppActive && !startupOffline" />
      <VersionningComponent v-if="!isImmersiveRoute && !startupOffline && !mobileAppActive" />
      <PwaInstallPrompt v-if="installPromptAllowed" />
      <OfflineBanner v-if="!startupOffline" />
      <PwaUpdatePrompt />
      <!-- Intégration du widget ConvAI -->
      <!-- <ConvaiWidget /> -->
      <!-- Centre de notifications gamification -->
      <GamificationNotification
        v-if="gamificationUserJourneyEnabled && gamificationUserId && !startupOffline"
        :user-id="gamificationUserId"
        :realtime-enabled="realtimeEnabled"
      />
    </div>

    <!-- Loader
    <Loader v-if="isLoading" /> -->
  </div>
</template>

<script>
import Toast from 'primevue/toast';
import ConfirmDialog from 'primevue/confirmdialog';
// import ConvaiWidget from '@/components/ui/ConvaiWidget.vue';
// import Loader from '@/components/common/utils/Loader.vue'; // Import du composant Loader
import VersionningComponent from './components/common/utils/VersionningComponent.vue'; // Import du nouveau composant
import { defineAsyncComponent } from 'vue';
// L'application mobile n'est chargée que sur téléphone : l'ordinateur ne la télécharge pas.
const MobileAppShell = defineAsyncComponent(() => import('@/mobile/shell/MobileAppShell.vue').then((module) => module.default));
import { useMobileViewport } from '@/mobile/shell/useMobileViewport';
import PwaInstallPrompt from '@/components/common/utils/PwaInstallPrompt.vue';
import OfflineBanner from '@/components/common/utils/OfflineBanner.vue';
import OfflineScreen from '@/components/common/utils/OfflineScreen.vue';
import { startupOffline } from '@/service/startupConnectivity';
import PwaUpdatePrompt from '@/components/common/utils/PwaUpdatePrompt.vue';
import GamificationNotification from '@/components/gamification/notifications/GamificationNotification.vue';
import questExpirationService from '@/service/questExpirationService';
import { mapState } from 'pinia';
import { useAuthStore } from '@/stores/authStore';
import { gamificationFeatures } from '@/config/gamificationFeatures';
import { runtimeFeatures } from '@/config/runtimeFeatures';
import gamificationIntegration from '@/service/gamificationIntegration';
import { recordDailyVisit } from '@/utils/dailyVisit';
import { isInstallPromptAllowed } from '@/utils/pwaInstall';
import { installToastAnnouncements } from '@/utils/announcementQueue';
import { installToastDedupe } from '@/utils/toastDedupe';
import AutoPageHeading from '@/components/common/utils/AutoPageHeading.vue';
import PageLoadFallback from '@/components/common/states/PageLoadFallback.vue';
import ToastEventBus from 'primevue/toasteventbus';
import { installStandaloneViewportFix } from '@/mobile/shell/standaloneViewport';

export default {
  name: "App",
  components: {
    Toast,
    ConfirmDialog,
    // ConvaiWidget,
    VersionningComponent,
    MobileAppShell,
    PwaInstallPrompt,
    OfflineBanner,
    OfflineScreen,
    PwaUpdatePrompt,
    GamificationNotification,
    AutoPageHeading,
    PageLoadFallback,
  },
  setup() {
    return { isMobileViewport: useMobileViewport(), startupOffline };
  },
  data() {
    return {
      isLoading: true, // État de chargement
      expirationCheckInterval: null, // ID de l'intervalle d'expiration
    };
  },
  computed: {
    ...mapState(useAuthStore, {
      gamificationUserId: (store) => store.user?.id || null,
    }),
    gamificationUserJourneyEnabled() {
      return gamificationFeatures.userJourney;
    },
    realtimeEnabled() {
      return runtimeFeatures.supabaseRealtime;
    },
    // L'application mobile remplace les pages d'ordinateur sur téléphone, une fois connecté.
    // Les pages publiques (connexion, pages plein écran) gardent leur affichage propre.
    mobileAppActive() {
      const meta = this.$route.meta || {};
      return this.isMobileViewport
        && Boolean(this.gamificationUserId)
        && this.gamificationUserId !== 'guest-user'
        && meta.hideMobileNav !== true
        && meta.immersive !== true;
    },
    isImmersiveRoute() {
      return this.$route.meta?.immersive === true;
    },
    installPromptAllowed() {
      return !this.startupOffline && isInstallPromptAllowed(this.gamificationUserId, this.$route.meta);
    },
    showHeaderIconsMobile() {
      const routeName = this.$route.name;
      // Liste des pages où on NE VEUT PAS les icônes
      const excluded = [
        'LoginHome',
        'CreatePostDialog',
        'StoryEditor',
        'StoryModal',
        'AddStory',
        'AddStoryCore',
        'AddStoryMobile',
        'CreateContentMobile',
      ];
      // Affiche uniquement sur mobile
      return window.innerWidth <= 600 && !excluded.includes(routeName);
    }
  },
  watch: {
    // Sous la barre d'onglets, aucune bande d'une autre couleur : la page prend
    // la couleur de la barre, et ne rebondit plus (seul l'écran courant défile).
    mobileAppActive: {
      immediate: true,
      handler(active) {
        document.documentElement.classList.toggle('m-app', Boolean(active));
      },
    },
    // Connexion du jour : comptée à l'ouverture, même si la session est restée active.
    gamificationUserId: {
      immediate: true,
      handler() {
        this.recordDailyVisit();
      },
    },
  },
  methods: {
    recordDailyVisit() {
      if (!this.gamificationUserJourneyEnabled || !this.gamificationUserId) return;
      recordDailyVisit({
        userId: this.gamificationUserId,
        onLogin: (userId, details) => gamificationIntegration.onLogin(userId, details),
        details: { loginMethod: 'session' },
      });
    },
    onVisibilityChange() {
      // Onglet laissé ouvert d'un jour à l'autre : le retour sur la page compte le nouveau jour.
      if (document.visibilityState === 'visible') this.recordDailyVisit();
    },
  },
  mounted() {
    // iPhone, application installée : hauteur de l'écran entier (voir standaloneViewport.js).
    this.removeStandaloneViewportFix = installStandaloneViewportFix();
    this.removeToastDedupe = installToastDedupe(ToastEventBus);
    this.removeToastAnnouncements = installToastAnnouncements(ToastEventBus);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    // Simuler un chargement de données (par exemple, lors du démarrage de l'application)
    setTimeout(() => {
      this.isLoading = false; // Masquer le loader après 3 secondes
    }, 3000); // Temps en millisecondes
    // 🕐 Démarrer la vérification automatique des quêtes expirées (toutes les 5 min)
    console.log('🚀 Démarrage service d\'expiration des quêtes...')
    this.expirationCheckInterval = questExpirationService.startPeriodicCheck(5)
  },
  beforeUnmount() {
    this.removeStandaloneViewportFix?.();
    this.removeToastAnnouncements?.();
    this.removeToastDedupe?.();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    // 🛑 Arrêter proprement la vérification à la fermeture de l'app
    if (this.expirationCheckInterval) {
      questExpirationService.stopPeriodicCheck(this.expirationCheckInterval)
    }
  },
};
</script>

<style scoped>
/* Contexte général de l'application */
.app-shell {
  position: relative;
  width: 100vw;
  height: 100vh;
  /* Hauteur réellement visible : sur téléphone, 100vh passe sous la barre du navigateur. */
  height: var(--app-height, 100dvh);
  overflow: hidden; /* Keep for background */
  display: flex;
  flex-direction: column;
  /* Application installée : le contenu reste sous l'encoche et hors des bords arrondis. */
  padding-block-start: env(safe-area-inset-top, 0px);
  padding-inline: env(safe-area-inset-left, 0px) env(safe-area-inset-right, 0px);
}

:global(html),
:global(body) {
  width: 100vw;
  height: 100vh;
  /* iPhone, application installée : même hauteur que la coque (standaloneViewport.js).
     iOS ne peint pas ce qui dépasse du document. */
  height: var(--app-height, 100dvh);
  margin: 0;
  padding: 0;
  overflow: hidden; /* Keep for background */
}

/* Conteneur des cercles */
.background-container {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  z-index: -1; /* Envoyer en arrière-plan */
  display: flex;
  justify-content: space-between;
  pointer-events: none; /* Empêche toute interaction avec les cercles */
}

/* Styles des cercles */
.bg-circle_jaune {
  width: 800px;
  height: 800px;
  border-radius: 50%;
  background: linear-gradient(129.96deg, #f1d063, #eff3f8);
  position: absolute;
  top: -35%;
  left: -200px;
  opacity: 0.5;
}

.bg-circle_violet {
  width: 800px;
  height: 800px;
  border-radius: 50%;
  background: linear-gradient(129.96deg, #6366f1, #eff3f8);
  position: absolute;
  bottom: -15%;
  right: -50%;
  transform: rotate(60deg);
  transform-origin: 0 0;
  opacity: 0.25;
}

/* Contenu de l'application */
.content {
  position: relative;
  z-index: 1; /* S'assurer que le contenu est au-dessus */
  flex-grow: 1; /* Take remaining space */
  overflow-y: auto; /* Allow scrolling */
  padding: var(--content-pad);
}

/* Application mobile : ancrée aux quatre bords de l'écran. Sur iPhone, en
   application installée, 100dvh s'arrête parfois avant le bas de l'écran et
   laissait un espace sous la barre d'onglets. */
.app-shell.app-shell--mobile-app {
  position: fixed;
  inset: 0 0 auto 0;
  width: auto;
  /* iPhone, application installée : iOS peut annoncer une fenêtre plus courte que
     l'écran, de la hauteur de la barre d'état, et la coque s'arrêtait avant le bas.
     --app-height, posée par standaloneViewport.js, prend alors l'écran entier. */
  height: var(--app-height, 100%);
  /* Zone de l'encoche (padding du haut) : couleur de l'en-tête. */
  background: var(--surface-ground);
  overscroll-behavior: none;
}

:global(html.m-app),
:global(html.m-app body) {
  background: var(--surface-card);
  /* Prioritaire sur la hauteur de `html` des thèmes. */
  height: var(--app-height, 100dvh);
  overscroll-behavior: none;
}

/* Application mobile : la coque occupe tout l'espace et gère son propre défilement. */
.content.content--mobile-app {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 0;
  overflow: hidden;
}

.app-shell--immersive {
  background: #ffffff;
}

.app-shell--immersive .content {
  padding: 0;
  background: #ffffff;
}

/* Responsive : masquer les cercles sur mobile */
@media (max-width: 768px) {
  .background-container {
    display: none;
  }

}
</style>
