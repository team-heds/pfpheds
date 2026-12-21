<template>
  <div class="jm" :class="{ 'jm--dark': isDark }">
    <div class="jm-top">
      <JobmatchingHeader />

      <section class="jm-wrap jm-hero">
        <h1 class="jm-hero__title">
          Trouve ta <span class="jm-highlight">place</span> en physiothérapie.
        </h1>
        <p class="jm-hero__lead">
          Emplois, remplacements et jobs d’été des institutions de Suisse romande, partenaires de la HEdS ou non.
          Toujours à jour&nbsp;: une offre disparaît à sa date limite.
        </p>

        <form class="jm-search" role="search" @submit.prevent="goToOffers">
          <label class="jm-search__field jm-search__field--wide">
            <span class="jm-search__icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            </span>
            <span class="jm-search__text">
              <span class="jm-search__label">Quoi</span>
              <input v-model="query" type="search" placeholder="Poste ou institution" />
            </span>
          </label>
          <label class="jm-search__field">
            <span class="jm-search__icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
            </span>
            <span class="jm-search__text">
              <span class="jm-search__label">Canton</span>
              <input v-model="cantonQuery" type="text" placeholder="Tous" autocomplete="off" />
            </span>
          </label>
          <label class="jm-search__field">
            <span class="jm-search__icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3.5" y="7" width="17" height="12" rx="2.5" /><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" /></svg>
            </span>
            <span class="jm-search__text">
              <span class="jm-search__label">Type</span>
              <input v-model="typeQuery" type="text" placeholder="Emploi, remplacement…" autocomplete="off" />
            </span>
          </label>
          <button type="submit" class="jm-search__submit">Rechercher</button>
        </form>

        <div class="jm-float jm-float--left" aria-hidden="true">
          <span class="jm-float__check">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M5 13l4 4 10-10" /></svg>
          </span>
          <span class="jm-float__strong">Partenaire HEdS</span>
        </div>
        <div v-if="nextClosing" class="jm-float jm-float--right" aria-hidden="true">
          <span class="jm-float__small">Ferme dans</span>
          <span class="jm-float__big">{{ nextClosing }}</span>
        </div>
      </section>

      <div id="domaines" class="jm-wrap jm-domains">
        <button
          v-for="domain in domains"
          :key="domain.label"
          type="button"
          class="jm-domain"
          :class="{ 'is-active': selectedDomain === domain.label }"
          :aria-pressed="selectedDomain === domain.label ? 'true' : 'false'"
          @click="toggleDomain(domain.label)"
        >
          <span class="jm-domain__icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path :d="domain.icon" /></svg>
          </span>
          <span class="jm-domain__label">{{ domain.label }}</span>
          <span class="jm-domain__count">{{ domain.count }} {{ domain.count === 1 ? 'offre' : 'offres' }}</span>
        </button>
      </div>
    </div>

    <section id="offres" class="jm-wrap jm-offers">
      <aside class="jm-aside">
        <div class="jm-teaser">
          <span class="jm-teaser__bar" aria-hidden="true"></span>
          <p class="jm-teaser__title">Matche les offres en un geste.</p>
          <a href="#matching" class="jm-btn jm-btn--yellow jm-btn--sm">Essayer</a>
        </div>
        <div class="jm-filters">
          <h2 class="jm-filters__title">Filtres</h2>
          <p class="jm-filters__group">Type d’offre</p>
          <label v-for="type in offerTypes" :key="type" class="jm-check">
            <input v-model="types[type]" type="checkbox" />
            {{ type }}
          </label>
          <p class="jm-filters__group">Institution</p>
          <label v-for="status in partnerStatuses" :key="status" class="jm-check">
            <input v-model="statuses[status]" type="checkbox" />
            {{ status }}
          </label>
        </div>
      </aside>

      <div class="jm-list">
        <div class="jm-list__head">
          <div class="jm-list__title">
            <h2>{{ selectedDomain || (hasSearch ? 'Résultats' : 'Ferment bientôt') }}</h2>
            <span class="jm-count">{{ filteredOffers.length }}</span>
          </div>
          <span class="jm-sort">Trier&nbsp;: <strong>date limite</strong></span>
        </div>

        <p v-if="loading" class="jm-empty" role="status">Chargement des offres…</p>
        <div v-else class="jm-grid">
          <article v-for="offer in visibleOffers" :key="offer.id" class="jm-job">
            <div class="jm-job__panel">
              <div class="jm-job__row">
                <span class="jm-date" :class="{ 'jm-date--soon': offer.closingSoon }">Jusqu’au {{ offer.until }}</span>
                <button
                  type="button"
                  class="jm-save"
                  :class="{ 'is-saved': saved[offer.id] }"
                  :aria-pressed="saved[offer.id] ? 'true' : 'false'"
                  aria-label="Enregistrer l’offre"
                  @click="saved[offer.id] = !saved[offer.id]"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" :fill="saved[offer.id] ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z" /></svg>
                </button>
              </div>
              <span class="jm-job__inst">{{ offer.institution }}</span>
              <h3 class="jm-job__title">{{ offer.title }}</h3>
              <div class="jm-tags">
                <span class="jm-tag" :class="offer.partner ? 'jm-tag--partner' : 'jm-tag--other'">
                  {{ offer.partner ? 'Partenaire HEdS' : 'Non partenaire' }}
                </span>
                <span class="jm-tag">{{ offer.type }}</span>
                <span class="jm-tag">{{ offer.domain }}</span>
              </div>
            </div>
            <div class="jm-job__foot">
              <span class="jm-job__meta">
                <strong>{{ offer.rate }}</strong>
                <span>{{ offer.place }}</span>
              </span>
              <button type="button" class="jm-btn jm-btn--outline jm-btn--sm" @click="openOffer(offer)">Voir</button>
            </div>
          </article>
        </div>
        <p v-if="!loading && !visibleOffers.length" class="jm-empty">
          {{ offers.length ? 'Aucune offre ne correspond à ces filtres. Retire un filtre pour en voir plus.' : 'Aucune offre ouverte pour le moment. Les institutions publient leurs places tout au long de l’année.' }}
        </p>
        <button
          v-if="filteredOffers.length > visibleOffers.length"
          type="button"
          class="jm-btn jm-btn--outline jm-more"
          @click="showAll = true"
        >
          Voir les {{ filteredOffers.length }} offres
        </button>
        <p v-if="demo" class="jm-note">Offres d’exemple : les offres réelles n’ont pas pu être chargées.</p>
      </div>
    </section>

    <section id="matching" class="jm-wrap">
      <div class="jm-match">
        <div class="jm-match__stage">
          <div class="jm-stack">
            <div class="jm-stack__back jm-stack__back--gray" aria-hidden="true"></div>
            <div class="jm-stack__back jm-stack__back--yellow" aria-hidden="true"></div>
            <article v-if="!currentCard" class="jm-card jm-card--empty">
              <p class="jm-body jm-body--sm">Les cartes apparaîtront dès que des offres seront publiées.</p>
            </article>
            <article v-else class="jm-card" :class="swipeClass">
              <div class="jm-card__photo">Photo de l’institution</div>
              <div class="jm-card__body">
                <span class="jm-job__inst">{{ currentCard.institution }}</span>
                <h3 class="jm-card__title">{{ currentCard.title }}</h3>
                <span class="jm-card__meta">{{ currentCard.domain }} · jusqu’au {{ currentCard.until }}</span>
                <div class="jm-card__actions">
                  <button type="button" class="jm-round" aria-label="Pas pour moi" @click="swipe(-1)">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                  <button type="button" class="jm-round jm-round--yellow" aria-label="J’aime cette offre" @click="swipe(1)">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-8-4.9-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 6.1-8 11-8 11z" /></svg>
                  </button>
                </div>
              </div>
            </article>
          </div>
          <div class="jm-favs" aria-live="polite">{{ favCount }} dans tes favoris</div>
        </div>
        <div class="jm-match__text">
          <h2 class="jm-display">J’aime, pas pour moi, suivante.</h2>
          <p class="jm-body">
            Dans hedsvs, les offres défilent une à une, triées selon ton profil&nbsp;: langues, canton, domaines.
            Tes coups de cœur restent dans ton profil, avec leur date limite. Essaie avec les boutons de la carte.
          </p>
          <a href="/home" class="jm-btn jm-btn--yellow">Ouvrir le matching</a>
          <span class="jm-small">Connexion avec ton compte HEdS.</span>
        </div>
      </div>
    </section>

    <section id="publier" class="jm-wrap jm-institutions">
      <div class="jm-panel jm-panel--intro">
        <h2 class="jm-panel__title">Vous recrutez des physios&nbsp;?</h2>
        <p class="jm-body">Partenaire de la HEdS ou non, publiez vos places chaque année sans créer de compte.</p>
        <div class="jm-panel__actions">
          <router-link to="/jobmatching/publier" class="jm-btn jm-btn--yellow">Publier une offre</router-link>
          <router-link :to="{ path: '/jobmatching/publier', query: { institution: 'autre' } }" class="jm-btn jm-btn--outline">Mon institution n’est pas partenaire</router-link>
        </div>
      </div>
      <div v-for="step in steps" :key="step.n" class="jm-panel">
        <span class="jm-step">{{ step.n }}</span>
        <h3 class="jm-panel__step">{{ step.title }}</h3>
        <p class="jm-body jm-body--sm">{{ step.text }}</p>
      </div>
    </section>

    <footer class="jm-footer">
      <div class="jm-wrap jm-footer__inner">
        <p class="jm-signature">
          <span class="jm-signature__light">hes .</span>{{ ' ' }}<span class="jm-signature__bold">so healthy</span><span class="jm-signature__dot">.</span>
        </p>
        <p class="jm-small">Haute École de Santé · HES-SO Valais-Wallis · Filière physiothérapie</p>
      </div>
    </footer>

    <dialog ref="offerDialog" class="jm-dialog" aria-labelledby="jm-dialog-title" @close="selected = null" @click.self="closeOffer">
      <div v-if="selected" class="jm-dialog__inner">
        <div class="jm-dialog__head">
          <div class="jm-tags">
            <span class="jm-tag" :class="selected.partner ? 'jm-tag--partner' : 'jm-tag--other'">
              {{ selected.partner ? 'Partenaire HEdS' : 'Non partenaire' }}
            </span>
            <span class="jm-tag">{{ selected.type }}</span>
            <span class="jm-tag">{{ selected.domain }}</span>
          </div>
          <button type="button" class="jm-dialog__close" aria-label="Fermer" @click="closeOffer">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <p class="jm-job__inst">{{ selected.institution }}</p>
        <h2 id="jm-dialog-title" class="jm-dialog__title">{{ selected.title }}</h2>
        <dl class="jm-facts">
          <div><dt>Lieu</dt><dd>{{ selected.place }}</dd></div>
          <div><dt>Taux et durée</dt><dd>{{ selected.rate }}</dd></div>
          <div v-if="selected.startsOn"><dt>Début</dt><dd>{{ longDate(selected.startsOn) }}</dd></div>
          <div><dt>Date limite</dt><dd>{{ selected.deadline ? longDate(selected.deadline) : selected.until }}</dd></div>
        </dl>
        <p v-if="selected.description" class="jm-dialog__text">{{ selected.description }}</p>

        <div class="jm-apply">
          <template v-if="demo">
            <p class="jm-small">Offre d’exemple : la candidature n’est pas disponible.</p>
          </template>
          <template v-else-if="selected.applicationMode === 'email' && selected.contactEmail">
            <a class="jm-btn jm-btn--yellow" :href="`mailto:${selected.contactEmail}?subject=${encodeURIComponent('Candidature : ' + selected.title)}`">Postuler par e-mail</a>
            <span class="jm-small">{{ selected.contactEmail }}</span>
          </template>
          <template v-else-if="selected.applicationMode === 'lien' && selected.applyUrl">
            <a class="jm-btn jm-btn--yellow" :href="selected.applyUrl" target="_blank" rel="noopener noreferrer">Postuler sur le site de l’institution</a>
          </template>
          <template v-else-if="applied[selected.id]">
            <p class="jm-apply__done" role="status">Candidature envoyée. Tu la retrouves dans ton profil, avec son suivi.</p>
          </template>
          <template v-else-if="isLoggedIn">
            <label class="jm-field">
              <span>Un mot pour l’institution (facultatif)</span>
              <textarea v-model="applyMessage" rows="3" maxlength="2000" placeholder="Tes disponibilités, ce qui t’intéresse dans ce poste…"></textarea>
            </label>
            <button type="button" class="jm-btn jm-btn--yellow" :disabled="applying" @click="apply">
              {{ applying ? 'Envoi…' : 'Postuler avec mon compte HEdS' }}
            </button>
          </template>
          <template v-else>
            <router-link class="jm-btn jm-btn--yellow" :to="{ path: '/home', query: { redirect: '/jobmatching' } }">Me connecter pour postuler</router-link>
            <span class="jm-small">Avec ton compte HEdS : la candidature et son suivi restent dans ton profil.</span>
          </template>
          <p v-if="applyError" class="jm-apply__error" role="alert">{{ applyError }}</p>
        </div>
      </div>
    </dialog>
  </div>
</template>

<script>
import './jobmatching-fonts.css'
import './jobmatching-theme.css'
import JobmatchingHeader from './JobmatchingHeader.vue'
import { useJobmatchingTheme } from './useJobmatchingTheme'
import { INSTITUTION_STEPS, OFFERS as DEMO_OFFERS, OFFER_TYPES, PARTNER_STATUSES, filterOffers } from './jobmatchingDemo'
import { countByDomain, formatLongDate, toOfferCard } from './jobmatchingCatalog'
import { applyToOffer, fetchPublicOffers, jobmatchingErrorMessage } from '@/service/jobmatchingService'
import { useAuthStore } from '@/stores/authStore'

const PAGE_SIZE = 6

const normalize = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

export default {
  name: 'JobmatchingHomeView',
  components: { JobmatchingHeader },
  setup() {
    const { isDark } = useJobmatchingTheme()
    const authStore = useAuthStore()
    return { isDark, authStore }
  },
  data() {
    return {
      query: '',
      cantonQuery: '',
      typeQuery: '',
      offers: [],
      loading: true,
      demo: false,
      showAll: false,
      offerTypes: OFFER_TYPES,
      partnerStatuses: PARTNER_STATUSES,
      steps: INSTITUTION_STEPS,
      selectedDomain: null,
      types: Object.fromEntries(OFFER_TYPES.map((type) => [type, true])),
      statuses: Object.fromEntries(PARTNER_STATUSES.map((status) => [status, true])),
      saved: {},
      cardIndex: 0,
      favCount: 0,
      swipeDirection: 0,
      selected: null,
      applyMessage: '',
      applying: false,
      applyError: '',
      applied: {},
    }
  },
  computed: {
    isLoggedIn() {
      return Boolean(this.authStore.isLoggedIn)
    },
    domains() {
      return countByDomain(this.offers)
    },
    hasSearch() {
      return Boolean(this.query.trim() || this.cantonQuery.trim() || this.typeQuery.trim())
    },
    filteredOffers() {
      const words = normalize(this.query)
      const canton = normalize(this.cantonQuery)
      const type = normalize(this.typeQuery)
      return filterOffers(this.offers, {
        domain: this.selectedDomain,
        types: this.types,
        statuses: this.statuses,
      }).filter((offer) => {
        if (words && !normalize(`${offer.title} ${offer.institution} ${offer.place}`).includes(words)) return false
        if (canton && !normalize(offer.place).includes(canton)) return false
        if (type && !normalize(offer.type).includes(type)) return false
        return true
      })
    },
    visibleOffers() {
      return this.showAll ? this.filteredOffers : this.filteredOffers.slice(0, PAGE_SIZE)
    },
    currentCard() {
      if (!this.offers.length) return null
      return this.offers[this.cardIndex % this.offers.length]
    },
    nextClosing() {
      const days = this.offers.map((offer) => offer.daysLeft).filter((value) => Number.isFinite(value))
      if (!days.length) return this.demo ? '3 jours' : ''
      const next = Math.min(...days)
      if (next <= 0) return 'aujourd’hui'
      return next === 1 ? '1 jour' : `${next} jours`
    },
    swipeClass() {
      if (this.swipeDirection > 0) return 'is-out-right'
      if (this.swipeDirection < 0) return 'is-out-left'
      return ''
    },
  },
  watch: {
    selectedDomain() {
      this.showAll = false
    },
  },
  mounted() {
    document.title = 'jobmatching · HEdS physiothérapie'
    this.load()
  },
  beforeUnmount() {
    clearTimeout(this.swipeTimer)
  },
  methods: {
    async load() {
      this.loading = true
      try {
        const rows = await fetchPublicOffers()
        this.offers = rows.map((row) => toOfferCard(row))
        this.demo = false
      } catch (error) {
        console.warn('[Jobmatching] Offres réelles indisponibles, affichage des offres d’exemple.', error)
        this.offers = DEMO_OFFERS
        this.demo = true
      } finally {
        this.loading = false
      }
    },
    longDate(iso) {
      return formatLongDate(iso)
    },
    toggleDomain(label) {
      this.selectedDomain = this.selectedDomain === label ? null : label
    },
    goToOffers() {
      this.showAll = false
      document.getElementById('offres')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    },
    openOffer(offer) {
      this.selected = offer
      this.applyMessage = ''
      this.applyError = ''
      this.$refs.offerDialog?.showModal?.()
    },
    closeOffer() {
      this.$refs.offerDialog?.close?.()
    },
    async apply() {
      if (!this.selected || this.applying) return
      this.applying = true
      this.applyError = ''
      try {
        await applyToOffer(this.selected.id, this.applyMessage)
        this.applied = { ...this.applied, [this.selected.id]: true }
      } catch (error) {
        this.applyError = jobmatchingErrorMessage(error)
      } finally {
        this.applying = false
      }
    },
    swipe(direction) {
      if (this.swipeDirection !== 0) return
      this.swipeDirection = direction
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      this.swipeTimer = setTimeout(() => {
        if (direction > 0) this.favCount += 1
        this.cardIndex += 1
        this.swipeDirection = 0
      }, reduceMotion ? 0 : 280)
    },
  },
}
</script>

<style scoped>

/* Héros */
.jm-hero { position: relative; padding-top: 72px; padding-bottom: 40px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 20px; }
.jm-hero__title {
  font-family: var(--jm-display); font-weight: 900; font-size: clamp(44px, 6.4vw, 88px); line-height: 0.98;
  letter-spacing: -0.035em; max-width: 960px; text-wrap: balance;
}
.jm-highlight { background: var(--jm-yellow); border-radius: 18px; padding: 0 16px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
.jm-hero__lead { font-size: 19px; line-height: 1.5; color: var(--jm-muted); max-width: 620px; }

.jm-search {
  margin-top: 16px; width: 100%; max-width: 980px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
  padding: 8px; background: var(--jm-surface); border: 1px solid var(--jm-line); border-radius: 28px;
  box-shadow: 0 20px 50px rgba(var(--jm-shadow), 0.08); text-align: left; box-sizing: border-box;
}
.jm-search__field { flex: 1 1 130px; display: flex; align-items: center; gap: 12px; padding: 8px 16px; border-left: 1px solid var(--jm-line); min-width: 0; }
.jm-search__field--wide { flex: 2 1 200px; border-left: 0; }
.jm-search__icon { width: 40px; height: 40px; flex: 0 0 40px; border: 1px solid var(--jm-line); border-radius: 999px; display: grid; place-items: center; }
.jm-search__text { display: flex; flex-direction: column; flex: 1; min-width: 0; }
.jm-search__label { font-size: 12px; font-weight: 700; color: var(--jm-soft); }
.jm-search input { border: 0; padding: 2px 0; font: inherit; font-size: 16px; color: var(--jm-ink); background: transparent; min-width: 0; outline-offset: 6px; }
.jm-search input::placeholder { color: var(--jm-placeholder); }
.jm-search__submit {
  flex: 0 0 auto; min-height: 60px; padding: 0 30px; border: 0; border-radius: 22px; background: var(--jm-yellow);
  color: var(--jm-ink); font: inherit; font-weight: 700; font-size: 17px; cursor: pointer;
}
.jm-search__submit:hover { background: var(--jm-yellow-hover); }

.jm-float {
  position: absolute; background: var(--jm-surface); border-radius: 16px; box-shadow: 0 12px 30px rgba(var(--jm-shadow), 0.08); padding: 10px 14px;
}
.jm-float--left { left: 24px; top: 300px; display: flex; align-items: center; gap: 10px; transform: rotate(-4deg); }
.jm-float--right { right: 24px; top: 250px; display: flex; flex-direction: column; gap: 2px; padding: 12px 16px; transform: rotate(3deg); text-align: left; }
.jm-float__check { width: 28px; height: 28px; border-radius: 999px; background: var(--jm-yellow); display: grid; place-items: center; }
.jm-float__strong { font-size: 14px; font-weight: 700; }
.jm-float__small { font-size: 12px; color: var(--jm-soft); }
.jm-float__big { font-family: var(--jm-display); font-weight: 900; font-size: 22px; }

/* Domaines */
.jm-domains { padding-top: 8px; display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 14px; }
.jm-domain {
  display: flex; flex-direction: column; align-items: flex-start; gap: 10px; padding: 18px; border-radius: 22px;
  border: 2px solid var(--jm-line); background: var(--jm-surface); color: var(--jm-ink); font: inherit; text-align: left; cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.jm-domain:hover { border-color: var(--jm-yellow); }
.jm-domain.is-active { border-color: var(--jm-yellow); box-shadow: 0 12px 30px rgba(var(--jm-shadow), 0.1); }
.jm-domain__icon { width: 44px; height: 44px; border-radius: 14px; background: var(--jm-panel); display: grid; place-items: center; }
.jm-domain.is-active .jm-domain__icon { background: var(--jm-yellow); }
.jm-domain__label { font-family: var(--jm-display); font-weight: 700; font-size: 17px; line-height: 1.15; }
.jm-domain__count { font-size: 14px; color: var(--jm-soft); }

/* Offres */
.jm-offers { padding-top: 72px; padding-bottom: 32px; display: flex; flex-wrap: wrap; gap: 32px; align-items: flex-start; }
.jm-aside { flex: 1 1 220px; max-width: 260px; display: flex; flex-direction: column; gap: 26px; }
.jm-teaser { border-radius: 24px; padding: 24px; background: var(--jm-surface); border: 1px solid var(--jm-line); display: flex; flex-direction: column; gap: 14px; }
.jm-teaser__bar { width: 36px; height: 6px; border-radius: 3px; background: var(--jm-yellow); }
.jm-teaser__title { font-family: var(--jm-display); font-weight: 900; font-size: 24px; line-height: 1.1; }
.jm-filters { display: flex; flex-direction: column; gap: 12px; }
.jm-filters__title { font-family: var(--jm-display); font-weight: 700; font-size: 20px; }
.jm-filters__group { margin-top: 8px !important; font-size: 14px; font-weight: 700; color: var(--jm-soft); }
.jm-check { display: flex; align-items: center; gap: 12px; min-height: 32px; font-size: 16px; cursor: pointer; }
.jm-check input { width: 20px; height: 20px; accent-color: var(--jm-yellow); }

.jm-list { flex: 999 1 600px; min-width: 0; display: flex; flex-direction: column; gap: 22px; }
.jm-list__head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
.jm-list__title { display: flex; align-items: center; gap: 14px; }
.jm-list__title h2 { font-family: var(--jm-display); font-weight: 700; font-size: 36px; letter-spacing: -0.02em; }
.jm-count { padding: 6px 14px; border: 1px solid var(--jm-line-strong); border-radius: 999px; font-size: 17px; font-weight: 500; font-variant-numeric: tabular-nums; }
.jm-sort { font-size: 15px; color: var(--jm-soft); }
.jm-sort strong { color: var(--jm-ink); }

.jm-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 18px; }
.jm-job {
  display: flex; flex-direction: column; padding: 8px; background: var(--jm-surface); border: 1px solid var(--jm-line); border-radius: 26px;
  transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.25s;
}
.jm-job:hover { transform: translateY(-4px); box-shadow: 0 18px 40px rgba(var(--jm-shadow), 0.1); }
.jm-job__panel { display: flex; flex-direction: column; gap: 10px; min-height: 236px; padding: 16px 18px 18px; background: var(--jm-panel); border-radius: 20px; box-sizing: border-box; }
.jm-job__row { display: flex; justify-content: space-between; align-items: center; }
.jm-date { padding: 7px 12px; border-radius: 999px; background: var(--jm-surface); font-size: 14px; font-weight: 500; }
.jm-date--soon { background: var(--jm-yellow); font-weight: 700; }
.jm-save { width: 40px; height: 40px; border: 0; border-radius: 999px; background: var(--jm-surface); color: var(--jm-ink); display: grid; place-items: center; cursor: pointer; }
.jm-save.is-saved { background: var(--jm-yellow); }
.jm-job__inst { margin-top: 8px; font-size: 14px; color: var(--jm-muted); }
.jm-job__title { font-family: var(--jm-display); font-weight: 700; font-size: 23px; line-height: 1.12; }
.jm-tags { margin-top: auto; display: flex; flex-wrap: wrap; gap: 6px; }
.jm-job__foot { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 14px 10px 8px 12px; }
.jm-job__meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.jm-job__meta strong { font-size: 16px; }
.jm-job__meta span { font-size: 14px; color: var(--jm-soft); }
.jm-empty { padding: 24px; border-radius: 20px; background: var(--jm-surface); font-size: 17px; color: var(--jm-muted); }
.jm-note { font-size: 13px; color: var(--jm-soft); }

/* Matching */
.jm-match {
  margin-top: 40px; display: flex; flex-wrap: wrap; align-items: center; gap: 48px; padding: clamp(32px, 5vw, 64px);
  background: var(--jm-surface); border: 1px solid var(--jm-line); border-radius: 36px;
}
.jm-match__stage { flex: 1 1 380px; position: relative; display: flex; justify-content: center; }
.jm-stack { position: relative; width: 100%; max-width: 340px; height: 420px; }
.jm-stack__back { position: absolute; border-radius: 26px; }
.jm-stack__back--gray { inset: 22px -18px -6px 18px; background: var(--jm-surface-2); transform: rotate(6deg); }
.jm-stack__back--yellow { inset: 10px -8px 6px 8px; background: var(--jm-yellow); transform: rotate(-3deg); }
.jm-card {
  position: absolute; inset: 0 0 16px 0; display: flex; flex-direction: column; padding: 8px; background: var(--jm-surface);
  border: 1px solid var(--jm-line); border-radius: 26px; box-shadow: 0 22px 50px rgba(var(--jm-shadow), 0.14);
  transition: transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.35s;
}
.jm-card.is-out-right { transform: translateX(140%) rotate(18deg); opacity: 0; }
.jm-card.is-out-left { transform: translateX(-140%) rotate(-18deg); opacity: 0; }
.jm-card__photo { height: 150px; border-radius: 20px; background: var(--jm-panel); display: grid; place-items: center; font-size: 14px; color: var(--jm-muted); }
.jm-card__body { flex: 1; display: flex; flex-direction: column; gap: 6px; padding: 16px 14px 10px; }
.jm-card__body .jm-job__inst { margin-top: 0; }
.jm-card__title { font-family: var(--jm-display); font-weight: 700; font-size: 22px; line-height: 1.12; }
.jm-card__meta { font-size: 14px; }
.jm-card__actions { margin-top: auto; display: flex; justify-content: center; gap: 12px; }
.jm-round {
  width: 60px; height: 60px; border: 1px solid var(--jm-line); border-radius: 999px; background: var(--jm-surface); color: var(--jm-ink);
  display: grid; place-items: center; cursor: pointer; box-shadow: 0 6px 16px rgba(var(--jm-shadow), 0.08);
}
.jm-round--yellow { border: 0; background: var(--jm-yellow); }
.jm-favs {
  position: absolute; right: 0; bottom: -14px; padding: 10px 14px; background: var(--jm-surface); border: 1px solid var(--jm-line);
  border-radius: 16px; box-shadow: 0 12px 30px rgba(var(--jm-shadow), 0.08); font-size: 14px; font-weight: 700;
}
.jm-match__text { flex: 1 1 380px; display: flex; flex-direction: column; gap: 18px; }
.jm-display { font-family: var(--jm-display); font-weight: 900; font-size: clamp(36px, 4.4vw, 56px); line-height: 1; letter-spacing: -0.03em; }
.jm-body { font-size: 18px; line-height: 1.55; color: var(--jm-muted); max-width: 480px; }
.jm-body--sm { font-size: 16px; line-height: 1.5; }

/* Institutions */
.jm-institutions { padding-top: 72px; padding-bottom: 72px; display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 18px; }
.jm-panel { display: flex; flex-direction: column; gap: 12px; min-height: 200px; padding: 30px; background: var(--jm-surface); border: 1px solid var(--jm-line); border-radius: 30px; }
.jm-panel--intro { gap: 16px; padding: 32px; }
.jm-panel__title { font-family: var(--jm-display); font-weight: 900; font-size: 34px; line-height: 1.05; letter-spacing: -0.02em; }
.jm-panel__actions { margin-top: auto; display: flex; flex-wrap: wrap; gap: 10px; }
.jm-panel__actions .jm-btn { padding: 0 18px; font-size: 15px; white-space: nowrap; }
.jm-step { width: 44px; height: 44px; border-radius: 999px; background: var(--jm-yellow); display: grid; place-items: center; font-family: var(--jm-display); font-weight: 900; font-size: 20px; }
.jm-panel__step { margin-top: auto !important; font-family: var(--jm-display); font-weight: 700; font-size: 22px; }



/* Détail d’une offre */
.jm-more { align-self: center; margin-top: 4px; background: transparent; color: var(--jm-ink); font: inherit; font-weight: 700; cursor: pointer; }
.jm-job__foot .jm-btn { background: transparent; color: var(--jm-ink); font: inherit; font-weight: 700; font-size: 15px; cursor: pointer; }
.jm-card--empty { display: grid; place-items: center; padding: 32px; text-align: center; }
.jm-dialog {
  width: min(640px, calc(100vw - 32px)); max-height: calc(100vh - 48px); padding: 0; border: 1px solid var(--jm-line);
  border-radius: 28px; background: var(--jm-surface); color: var(--jm-ink); box-shadow: 0 30px 80px rgba(var(--jm-shadow), 0.3);
}
.jm-dialog::backdrop { background: rgba(18, 17, 16, 0.55); backdrop-filter: blur(2px); }
.jm-dialog__inner { display: flex; flex-direction: column; gap: 14px; padding: 28px; }
.jm-dialog__head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.jm-dialog__close { width: 44px; height: 44px; flex: 0 0 44px; border: 1px solid var(--jm-line); border-radius: 999px; background: var(--jm-surface); color: var(--jm-ink); display: grid; place-items: center; cursor: pointer; }
.jm-dialog__title { font-family: var(--jm-display); font-weight: 900; font-size: clamp(26px, 4vw, 34px); line-height: 1.05; letter-spacing: -0.02em; }
.jm-dialog__text { font-size: 16px; line-height: 1.6; color: var(--jm-muted); white-space: pre-line; overflow-wrap: anywhere; }
.jm-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 4px 0 0; padding: 16px; background: var(--jm-panel); border-radius: 18px; }
.jm-facts dt { font-size: 12px; font-weight: 700; color: var(--jm-soft); }
.jm-facts dd { margin: 2px 0 0; font-size: 15px; font-weight: 500; }
.jm-apply { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding-top: 6px; border-top: 1px solid var(--jm-line); }
.jm-apply .jm-btn { border: 0; font: inherit; font-weight: 700; cursor: pointer; }
.jm-apply .jm-btn:disabled { opacity: 0.6; cursor: progress; }
.jm-apply__done { padding: 12px 16px; border-radius: 14px; background: var(--jm-panel); font-weight: 500; }
.jm-apply__error { flex-basis: 100%; color: #b3261e; font-weight: 500; }
.jm--dark .jm-apply__error { color: #ffb4ab; }
.jm-field { flex-basis: 100%; display: flex; flex-direction: column; gap: 6px; font-size: 14px; font-weight: 700; color: var(--jm-soft); }
.jm-field textarea { width: 100%; box-sizing: border-box; padding: 12px 14px; border: 1px solid var(--jm-line-strong); border-radius: 14px; background: var(--jm-bg); color: var(--jm-ink); font: inherit; font-size: 16px; font-weight: 400; resize: vertical; }
.jm-field textarea:focus-visible { outline: 3px solid var(--jm-yellow); outline-offset: 2px; }

@media (max-width: 900px) {
  .jm-float { display: none; }
  .jm-aside { max-width: none; }
}

@media (max-width: 640px) {
  .jm-hero { padding-top: 48px; }
  .jm-search__field { border-left: 0; border-top: 1px solid var(--jm-line); flex-basis: 100%; }
  .jm-search__field--wide { border-top: 0; }
  .jm-search__submit { flex: 1 1 100%; }
  .jm-list__title h2 { font-size: 28px; }
  .jm-domains { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .jm-domain { padding: 14px; }
  .jm-match { padding: 28px 20px 48px; border-radius: 28px; }
  .jm-dialog__inner { padding: 22px 18px; }
  .jm-facts { grid-template-columns: 1fr; }
}

@media (prefers-reduced-motion: reduce) {
  .jm-job, .jm-card, .jm-domain { transition: none; }
  .jm-job:hover { transform: none; }
}
</style>
