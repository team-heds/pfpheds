<template>
  <div class="institution-page">
    <div v-if="isMobile">
      <HeaderIcons />
    </div>
    <Navbar />
    <!-- Layout principal avec sidebars et contenu central -->
    <SocialThreeColumnLayout>
      <!-- Sidebar Gauche -->
      <template #left>
        <LeftSidebar />
      </template>

      <!-- Contenu Principal scrollable -->
      <div class="main-content institution-center-scrollable">
        <section class="content-section">
          <div class="container">
            <header class="page-header">
              <h1 class="title">Institutions</h1>
              <p class="subtitle">
                Découvrez les institutions partenaires de notre réseau
              </p>
              <div v-if="externalInstitutions.length" class="status-switch" role="group" aria-label="Statut des institutions">
                <button
                  v-for="option in statusOptions"
                  :key="option.value || 'all'"
                  type="button"
                  class="status-switch__btn"
                  :aria-pressed="statusFilter === option.value ? 'true' : 'false'"
                  @click="statusFilter = option.value"
                >{{ option.label }}</button>
              </div>
            </header>

            <div class="mobile-filters">
              <FilterSidebar
                id-prefix="institution-list-mobile-filters"
                v-model:filters="activeFilters"
                v-model:search-term="searchTerm"
                :cantons="cantonsList"
                :result-count="filteredInstitutions.length"
                @clear="clearFilters"
              />
            </div>

            <!-- Zone défilante pour la grille -->
            <div class="grid-scrollable-wrapper">
              <!-- Grille auto-adaptative pour les cartes -->
              <EmptyState v-if="filteredInstitutions.length === 0" title="Aucune institution trouvée" description="Modifiez votre recherche ou effacez les filtres actifs." action-label="Effacer les filtres" @action="clearFilters" />
              <div v-else class="grid-container">
                <div
                  v-for="(institution, index) in filteredInstitutions"
                  :key="institution.InstitutionId || institution.id || index"
                  class="card-wrapper"
                >
                  <Card
                    class="institution-card surface-card"
                  >
                    <template #header>
                      <div class="card-header">
                        <img :src="getInstitutionImage(institution)" :alt="`Illustration de ${institution.Name}`" class="card-image" @error="showInstitutionPlaceholder" />
                        <Tag v-if="institution.Canton" class="card-tag">{{ institution.Canton }}</Tag>
                        <Tag v-if="institution.external" class="card-tag card-tag--external" severity="secondary">Non partenaire</Tag>
                      </div>
                      <p ref="institutionName" class="card-title">{{ institution.Name }}</p>
                    </template>
                    <template #subtitle>
                      <div class="card-subtitle">
                        <p>
                          {{ institution.Locality }}
                          <Tag v-if="institution.Language" severity="primary">{{ institution.Language }}</Tag>
                        </p>
                        <p :class="descriptionClass" class="card-description">
                          {{ institution.external
                            ? 'Institution non partenaire de la HEdS, connue par ses offres d’emploi.'
                            : truncateText(institution.Description || 'Pas de description disponible', 100) }}
                        </p>
                      </div>
                    </template>
                    <template #content>
                      <div class="button-container">
                        <PrimeButton
                          class="action-button"
                          @click="goToDetails(institution)"
                          label="Détails"
                          icon="pi pi-info-circle"
                          outlined
                        />
                        <a
                          :href="formatUrl(institution.URL)"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="external-link"
                          :class="{ 'link-disabled': !institution.URL }"
                        >
                          <span class="p-button-icon pi pi-external-link"></span>
                          <span class="link-label">Site web</span>
                        </a>
                      </div>
                    </template>
                  </Card>
                </div>
              </div>
            </div>

          </div>
        </section>
      </div>

      <!-- Sidebar Droite -->
      <template #right>
        <FilterSidebar
          id-prefix="institution-list-desktop-filters"
          v-model:filters="activeFilters"
          v-model:search-term="searchTerm"
          :cantons="cantonsList"
          :result-count="filteredInstitutions.length"
          @clear="clearFilters"
        />
      </template>
    </SocialThreeColumnLayout>
  </div>
</template>

<script>
import { ref } from 'vue'
import { usePageListContext } from '@/composables/usePageListContext'
import { useInstitutionsStore } from '@/stores/institutionsStore'
import { usePlacesStore } from '@/stores/placesStore'
import Navbar from '@/components/common/utils/Navbar.vue'
import PrimeButton from 'primevue/button';
import Card from 'primevue/card';
import Tag from 'primevue/tag';
import LeftSidebar from '@/components/social/library/LeftSidebar.vue'
import FilterSidebar from '@/components/common/filters/FilterSidebar.vue'
import HeaderIcons from '@/components/common/utils/HeaderIcons.vue'
import EmptyState from '@/components/common/states/EmptyState.vue'
import SocialThreeColumnLayout from '@/components/common/layouts/SocialThreeColumnLayout.vue'
import { filterInstitutions, getAvailableCantons } from '@/service/institutionFiltersService'
import { INSTITUTION_STATUS_OPTIONS, institutionRoute, withExternalInstitutions } from '@/service/externalInstitutions'
import { useExternalInstitutions } from '@/composables/useExternalInstitutions'
import { institutionImageOf, showInstitutionPlaceholder } from '@/utils/institutionImage'

export default {
  name: 'InstitutionPage',
  components: {
    FilterSidebar,
    Navbar,
    PrimeButton,
    Card,
    Tag,
    LeftSidebar,
    HeaderIcons,
    EmptyState,
    SocialThreeColumnLayout
  },
  data() {
    return {
      descriptionClass: 'description',
      cantonsList: [], // Liste dynamique des cantons
      isMobile: window.innerWidth < 768,
    };
  },
  setup() {
    const institutionsStore = useInstitutionsStore();
    const placesStore = usePlacesStore();
    const searchTerm = ref('');
    const activeFilters = ref({ cantons: [], criter: [], pfp: [], languages: [] });
    // Statut : '' (toutes), 'partenaire' ou 'non-partenaire' (fiches créées par le jobmatching).
    const statusFilter = ref('');
    usePageListContext('institutions', { searchTerm, activeFilters });
    const { externalInstitutions, loadExternalInstitutions } = useExternalInstitutions();
    return {
      institutionsStore, placesStore, searchTerm, activeFilters, statusFilter,
      externalInstitutions, loadExternalInstitutions, statusOptions: INSTITUTION_STATUS_OPTIONS,
    };
  },
  computed: {
    allInstitutions() {
      return this.institutionsStore.institutions;
    },
    filteredInstitutions() {
      return filterInstitutions({
        institutions: withExternalInstitutions(this.allInstitutions, this.externalInstitutions, this.statusFilter),
        places: this.placesStore?.places || [],
        filters: this.activeFilters,
        searchTerm: this.searchTerm,
      });
    }
  },
  methods: {
    getInstitutionImage(institution) {
      return institutionImageOf(institution);
    },
    showInstitutionPlaceholder,
    truncateText(text, length) {
      if (text && text.length > length) {
        return text.substring(0, length) + '...';
      }
      return text;
    },
    async fetchInstitutions() {
      try {
        console.log('📥 Fetching institutions from store...');
        await this.institutionsStore.fetchInstitutions();
        console.log('✅ Institutions loaded:', this.allInstitutions.length);
        
        // Génère la liste unique des cantons présents
        this.cantonsList = getAvailableCantons(this.allInstitutions);
        this.loadExternalInstitutions().then(() => {
          this.cantonsList = getAvailableCantons(withExternalInstitutions(this.allInstitutions, this.externalInstitutions));
        });
        console.log('📍 Available cantons:', this.cantonsList);
        
        this.$nextTick(() => {
          this.adjustDescriptionHeight();
        });
      } catch (error) {
        console.error('❌ Error fetching institutions:', error);
      }
    },
    adjustDescriptionHeight() {
      const nameElements = this.$refs.institutionName;
      if (nameElements && Array.isArray(nameElements)) {
        nameElements.forEach(nameElement => {
          const lineHeight = parseInt(getComputedStyle(nameElement).lineHeight, 10);
          const nameHeight = nameElement.clientHeight;
          if (nameHeight > lineHeight * 2) {
            this.descriptionClass = 'description-two-lines';
          } else {
            this.descriptionClass = 'description';
          }
        });
      }
    },
    formatUrl(url) {
      if (!url) return '#'
      if (url.startsWith('http://') || url.startsWith('https://')) return url
      return 'https://' + url
    },
    goToDetails(institution) {
      const target = institutionRoute(institution);
      if (target) this.$router.push(target);
    },
    clearFilters() {
      this.searchTerm = '';
      this.statusFilter = '';
      this.activeFilters = { cantons: [], criter: [], pfp: [], languages: [] };
    },
    updateIsMobile() {
      this.isMobile = window.innerWidth < 768;
    }
  },
  mounted() {
    this.fetchInstitutions();
    this.placesStore.fetchPlaces();
    // Gestion responsive
    window.addEventListener('resize', this.updateIsMobile);
  },
  beforeUnmount() {
    window.removeEventListener('resize', this.updateIsMobile);
  },
};
</script>

<style scoped>
/* Contenu Principal */
.main-content {
  height: 100%;
  overflow-y: auto; /* Scroll central uniquement */
}

/* Section de contenu */
.content-section {
  padding: 2rem;
}

.mobile-filters { display: none; margin-bottom: 1.5rem; }

/* Header de la page */
.page-header {
  text-align: center;
  margin-bottom: 2rem;
}
.title {
  color: var(--text-color);
  font-size: 3rem;
  font-weight: bold;
}
.subtitle {
  color: var(--text-color-secondary);
  font-size: 1.25rem;
}

/* Choix du statut : partenaires HEdS ou fiches non partenaires du jobmatching */
.status-switch {
  display: inline-flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: .25rem;
  margin-top: 1rem;
  padding: .25rem;
  border: 1px solid var(--surface-border);
  border-radius: 999px;
  background: var(--surface-card);
}
.status-switch__btn {
  min-height: 2.5rem;
  padding: 0 1rem;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--text-color-secondary);
  font: inherit;
  font-size: .9rem;
  font-weight: 600;
  cursor: pointer;
}
.status-switch__btn[aria-pressed='true'] { background: #f3c300; color: #26231c; }
.status-switch__btn:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
@media (hover: hover) {
  .status-switch__btn[aria-pressed='false']:hover { color: var(--text-color); }
}
.card-tag--external { left: auto; right: 20px; }

/* Zone scrollable pour la grille (scrollbar masquée) */
.grid-scrollable-wrapper {
  margin-bottom: 2rem;
  /* Masquer la scrollbar pour Webkit */
  -webkit-overflow-scrolling: touch;
}
.grid-scrollable-wrapper::-webkit-scrollbar {
  display: none;
}
.grid-scrollable-wrapper {
  -ms-overflow-style: none; /* IE et Edge */
  scrollbar-width: none; /* Firefox */
}

/* Grille auto-adaptative pour les cartes */
.grid-container {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(20rem, 1fr));
  gap: 2rem;
  margin: 0 auto;
}

/* Cartes et wrappers */
.card-wrapper {
  display: flex;
  justify-content: center;
}
.institution-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  width: 100%;
  max-width: 20rem;
  height: 100%;
}
.card-image {
  width: 100%;
  height: 13rem;
  object-fit: cover;
  border-radius: 0.5rem;
  margin-bottom: 1rem;
}

/* Description */
.description {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
  height: calc(3 * 1.5em);
}
.description-two-lines {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
  height: calc(2 * 1.5em);
}

/* Carte Header et Titre */
.card-header {
  position: relative;
}
.card-tag {
  position: absolute;
  top: 20px;
  left: 20px;
}
.card-title {
  text-align: center;
  font-size: 1.25rem;
  font-weight: bold;
  margin: 0.5rem 0;
}

/* Carte Subtitle et Description */
.card-subtitle {
  text-align: center;
}
.card-description {
  margin: 0;
}

/* Boutons dans la carte */
.button-container {
  display: flex;
  justify-content: center;
  gap: 1rem;
  margin-top: 1rem;
}
.action-button {
  margin: 0.5rem;
}
.external-link {
  display: flex;
  align-items: center;
  text-decoration: none;
  color: inherit;
}
.link-label {
  margin-left: 0.5rem;
}
.link-disabled {
  opacity: 0.4;
  pointer-events: none;
}

/* Pagination */
.paginator {
  display: flex;
  justify-content: center;
  margin-top: 2rem;
}

.institution-center-scrollable {
  height: 100%;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 2rem;
  padding-bottom: 6rem;
  scrollbar-width: none;
}
.institution-center-scrollable::-webkit-scrollbar {
  width: 0;
  height: 0;
}

@media (max-width: 63.99rem) {
  .mobile-filters { display: block; }
}

@media (max-width: 38rem) {
  .institution-center-scrollable,
  .content-section { padding-inline: 1rem; }
  .title { font-size: 2.25rem; }
  .subtitle { font-size: 1rem; }
  .grid-container { grid-template-columns: minmax(0, 1fr); gap: 0.75rem; }

  /* Téléphone : une liste compacte (vignette à gauche, texte à droite) au
     lieu de grandes cartes d'un écran chacune. */
  .institution-center-scrollable,
  .content-section { padding: 0; }
  .institution-center-scrollable { padding-bottom: 1rem; }
  .page-header { margin-bottom: 1rem; text-align: left; }
  .title { margin: 0.25rem 0; font-size: 1.75rem; }
  .subtitle { margin: 0; font-size: 0.9rem; }
  .mobile-filters { margin-bottom: 1rem; }
  .institution-card {
    display: grid;
    grid-template-columns: 5.5rem minmax(0, 1fr);
    align-items: start;
    column-gap: 0.75rem;
    max-width: none;
    height: auto;
    padding: 0.75rem;
  }
  .institution-card :deep(.p-card-header),
  .institution-card :deep(.p-card-body),
  .institution-card :deep(.p-card-content) { display: contents; }
  .card-header { grid-column: 1; grid-row: 1 / span 2; }
  .card-image { width: 5.5rem; height: 5.5rem; margin: 0; border-radius: 0.75rem; }
  .card-tag { top: 0.25rem; left: 0.25rem; font-size: 0.7rem; }
  .card-title { grid-column: 2; margin: 0; font-size: 1rem; line-height: 1.3; text-align: left; overflow-wrap: anywhere; }
  .institution-card :deep(.p-card-subtitle) { grid-column: 2; margin: 0.25rem 0 0; }
  .card-subtitle { text-align: left; }
  .card-subtitle p { margin: 0; }
  .card-description { display: none; }
  .button-container { grid-column: 1 / -1; justify-content: flex-start; gap: 0.5rem; margin-top: 0.75rem; }
  .action-button { flex: 1 1 0; min-height: 2.75rem; margin: 0; }
  .external-link { flex: 1 1 0; justify-content: center; min-height: 2.75rem; border: 1px solid var(--surface-border); border-radius: 0.5rem; }
}
</style>
