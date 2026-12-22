<template>
  <AdminLayout wide>
    <div class="jma">
      <header class="jma-heading">
        <div>
          <p class="jma-eyebrow">Administration · physiothérapie</p>
          <h1>Jobmatching</h1>
          <p class="jma-copy">
            Les institutions déposent leurs offres sans compte. Relisez chaque offre avant de la publier ;
            elle quitte la page à sa date limite et elle est effacée 90 jours plus tard.
          </p>
        </div>
        <div class="jma-heading__links">
          <RouterLink class="jma-button jma-button--primary" to="/jobmatching" target="_blank">
            Voir la page publique <i class="pi pi-arrow-up-right" aria-hidden="true" />
          </RouterLink>
          <RouterLink class="jma-button" to="/jobmatching/publier" target="_blank">Formulaire des institutions</RouterLink>
        </div>
      </header>

      <nav class="jma-tabs" aria-label="Filtrer les offres">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          :class="{ active: filter === tab.key }"
          :aria-pressed="filter === tab.key ? 'true' : 'false'"
          @click="filter = tab.key"
        >
          {{ tab.label }} <span class="jma-tabs__count">{{ tab.count }}</span>
        </button>
      </nav>

      <p v-if="message" class="jma-notice" :class="{ 'jma-notice--error': failed }" role="status">{{ message }}</p>
      <div v-if="loading" class="jma-empty" role="status"><i class="pi pi-spin pi-spinner" aria-hidden="true" /> Chargement des offres…</div>

      <div v-else-if="visible.length" class="jma-list">
        <article v-for="offer in visible" :key="offer.id" class="jma-card">
          <div class="jma-card__top">
            <div>
              <p class="jma-card__inst">
                {{ offer.institution_name }}
                <span class="jma-badge" :class="offer.is_partner ? 'jma-badge--partner' : 'jma-badge--other'">
                  {{ offer.is_partner ? 'Partenaire HEdS' : 'Hors liste' }}
                </span>
              </p>
              <h2>{{ offer.title }}</h2>
              <p class="jma-card__meta">Reçue le {{ formatDateTime(offer.created_at) }}</p>
            </div>
            <span class="jma-status" :class="`jma-status--${displayStatus(offer)}`">{{ displayStatusLabel(offer) }}</span>
          </div>

          <dl class="jma-facts">
            <div><dt>Type</dt><dd>{{ offerTypeLabel(offer.offer_type) }}</dd></div>
            <div><dt>Domaine</dt><dd>{{ domainLabel(offer.domain) }}</dd></div>
            <div><dt>Lieu</dt><dd>{{ offer.locality }} ({{ offer.canton }})</dd></div>
            <div v-if="offer.workload || offer.duration"><dt>Taux et durée</dt><dd>{{ [offer.duration, offer.workload].filter(Boolean).join(' · ') }}</dd></div>
            <div v-if="offer.starts_on"><dt>Début</dt><dd>{{ formatLongDate(offer.starts_on) }}</dd></div>
            <div><dt>Date limite</dt><dd>{{ formatLongDate(offer.deadline) }}</dd></div>
            <div><dt>Contact</dt><dd>{{ offer.contact_name }}</dd></div>
            <div><dt>E-mail</dt><dd><a :href="`mailto:${offer.contact_email}`">{{ offer.contact_email }}</a></dd></div>
            <div v-if="offer.contact_phone"><dt>Téléphone</dt><dd><a :href="`tel:${offer.contact_phone.replace(/\s+/g, '')}`">{{ offer.contact_phone }}</a></dd></div>
            <div><dt>Candidatures</dt><dd>{{ applicationLabel(offer) }}</dd></div>
          </dl>
          <p v-if="offer.description" class="jma-card__text">{{ offer.description }}</p>

          <details
            v-if="offer.application_mode === 'plateforme' && offer.applicationsCount"
            class="jma-apps"
            @toggle="(event) => event.target.open && loadApplications(offer)"
          >
            <summary>Candidatures ({{ offer.applicationsCount }})</summary>
            <p v-if="applications[offer.id] === undefined" class="jma-apps__hint">Chargement…</p>
            <ul v-else class="jma-apps__list">
              <li v-for="item in applications[offer.id]" :key="item.id" class="jma-apps__item">
                <div class="jma-apps__who">
                  <strong>{{ item.student_name || 'Étudiant·e' }}</strong>
                  <span v-if="item.student_class">{{ item.student_class }}</span>
                  <a v-if="item.student_email" :href="`mailto:${item.student_email}`">{{ item.student_email }}</a>
                  <span class="jma-apps__when">
                    Envoyée le {{ formatDateTime(item.created_at) }} ·
                    {{ item.notified_at ? `transmise à l’institution le ${formatDateTime(item.notified_at)}` : 'transmission à l’institution en attente' }}
                  </span>
                </div>
                <p v-if="item.message" class="jma-apps__message">{{ item.message }}</p>
                <label class="jma-apps__status">
                  <span>Suivi</span>
                  <select
                    :value="item.status"
                    :disabled="item.status === 'retiree' || savingApplication === item.id"
                    @change="(event) => updateApplication(item, event.target.value)"
                  >
                    <option v-for="status in applicationStatusOptions(item)" :key="status.key" :value="status.key">{{ status.label }}</option>
                  </select>
                </label>
              </li>
            </ul>
          </details>

          <div v-if="!offer.is_partner" class="jma-link">
            <label :for="`jma-link-${offer.id}`">Rattacher à une fiche institution de hedsvs (elle devient « Partenaire HEdS »)</label>
            <div class="jma-link__row">
              <input
                :id="`jma-link-${offer.id}`"
                v-model="linkDrafts[offer.id]"
                type="text"
                list="jma-partners"
                autocomplete="off"
                placeholder="Nom de l’institution"
                @focus="loadPartners"
              />
              <button
                type="button"
                class="jma-button"
                :disabled="savingId === offer.id || !partnerByName(linkDrafts[offer.id])"
                @click="linkInstitution(offer)"
              >
                <i class="pi pi-link" aria-hidden="true" />Rattacher
              </button>
            </div>
          </div>

          <label class="jma-note">
            <span>Note interne (motif d’un refus, échange avec l’institution…)</span>
            <textarea v-model="drafts[offer.id]" rows="2" maxlength="2000" />
          </label>

          <div class="jma-actions">
            <button
              v-if="offer.status !== 'published'"
              type="button"
              class="jma-button jma-button--primary"
              :disabled="savingId === offer.id"
              @click="save(offer, 'published')"
            >
              <i class="pi pi-check" aria-hidden="true" />Publier
            </button>
            <button
              v-if="offer.status === 'pending'"
              type="button"
              class="jma-button"
              :disabled="savingId === offer.id"
              @click="save(offer, 'rejected')"
            >
              <i class="pi pi-times" aria-hidden="true" />Refuser
            </button>
            <button
              v-if="offer.status === 'published'"
              type="button"
              class="jma-button"
              :disabled="savingId === offer.id"
              @click="save(offer, 'archived')"
            >
              <i class="pi pi-eye-slash" aria-hidden="true" />Retirer de la page
            </button>
            <button
              v-if="(drafts[offer.id] || '') !== (offer.review_note || '')"
              type="button"
              class="jma-button"
              :disabled="savingId === offer.id"
              @click="save(offer)"
            >
              <i class="pi pi-save" aria-hidden="true" />Enregistrer la note
            </button>
            <a class="jma-button jma-button--ghost" :href="replyLink(offer)"><i class="pi pi-envelope" aria-hidden="true" />Écrire à l’institution</a>
          </div>
        </article>
      </div>

      <div v-else class="jma-empty">
        <i class="pi pi-inbox" aria-hidden="true" />
        <h2>{{ offers.length ? 'Aucune offre dans cette vue' : 'Aucune offre pour le moment' }}</h2>
        <p>Les offres envoyées depuis le formulaire des institutions apparaîtront ici.</p>
      </div>

      <datalist id="jma-partners">
        <option v-for="partner in partners" :key="partner.id" :value="partner.name">{{ partner.locality }}</option>
      </datalist>
    </div>
  </AdminLayout>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import AdminLayout from '@/components/admin/layouts/AdminLayout.vue'
import { useAuthStore } from '@/stores/authStore'
import {
  fetchPartnerInstitutions,
  linkOfferInstitution,
  listOfferApplications,
  listOffersForReview,
  reviewOffer,
  setApplicationStatus,
} from '@/service/jobmatchingService'
import {
  APPLICATION_STATUSES,
  domainLabel,
  formatLongDate,
  offerStatusLabel,
  offerTypeLabel,
  zurichToday,
} from '@/views/jobmatching/jobmatchingCatalog'

const authStore = useAuthStore()
const offers = ref([])
const drafts = reactive({})
const filter = ref('pending')
const loading = ref(true)
const savingId = ref(null)
const message = ref('')
const failed = ref(false)
const today = zurichToday()
const applications = reactive({})
const savingApplication = ref(null)
const partners = ref([])
const linkDrafts = reactive({})
let partnersLoading = null

// Une offre publiée dont la date limite est passée n'est plus visible : on l'affiche « échue ».
const isExpired = (offer) => offer.deadline < today
const displayStatus = (offer) => (offer.status === 'published' && isExpired(offer) ? 'expired' : offer.status)
const displayStatusLabel = (offer) => (displayStatus(offer) === 'expired' ? 'Échue' : offerStatusLabel(offer.status))

const TABS = [
  { key: 'pending', label: 'À valider', match: (offer) => offer.status === 'pending' },
  { key: 'published', label: 'En ligne', match: (offer) => offer.status === 'published' && !isExpired(offer) },
  { key: 'expired', label: 'Échues', match: (offer) => offer.status === 'published' && isExpired(offer) },
  { key: 'closed', label: 'Refusées ou retirées', match: (offer) => ['rejected', 'archived'].includes(offer.status) },
  { key: 'all', label: 'Toutes', match: () => true },
]
const tabs = computed(() => TABS.map((tab) => ({ ...tab, count: offers.value.filter(tab.match).length })))
const visible = computed(() => offers.value.filter(TABS.find((tab) => tab.key === filter.value).match))

const formatDateTime = (value) =>
  new Intl.DateTimeFormat('fr-CH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Zurich' }).format(new Date(value))
const notify = (text, error = false) => {
  message.value = text
  failed.value = error
}

function applicationLabel(offer) {
  const count = offer.applicationsCount || 0
  if (offer.application_mode === 'email') return 'Par e-mail à l’institution'
  if (offer.application_mode === 'lien') return 'Sur le site de l’institution'
  return count ? `${count} sur hedsvs` : 'Sur hedsvs (aucune pour l’instant)'
}

function replyLink(offer) {
  const subject = encodeURIComponent(`Votre offre « ${offer.title} » sur jobmatching HEdS`)
  return `mailto:${offer.contact_email}?subject=${subject}`
}

async function load() {
  loading.value = true
  try {
    offers.value = await listOffersForReview()
    offers.value.forEach((offer) => {
      drafts[offer.id] = offer.review_note || ''
    })
    if (!offers.value.some(TABS[0].match) && offers.value.length) filter.value = 'published'
  } catch (error) {
    notify(`Impossible de charger les offres : ${error.message}`, true)
  } finally {
    loading.value = false
  }
}

const DONE = { published: 'publiée', rejected: 'refusée', archived: 'retirée de la page' }

async function save(offer, status) {
  savingId.value = offer.id
  try {
    const saved = await reviewOffer(offer.id, { status, reviewNote: drafts[offer.id] }, authStore.user?.id)
    Object.assign(offer, saved)
    drafts[offer.id] = saved.review_note || ''
    notify(status ? `« ${offer.title} » : offre ${DONE[status]}.` : 'Note enregistrée.')
  } catch (error) {
    notify(`Enregistrement impossible : ${error.message}`, true)
  } finally {
    savingId.value = null
  }
}

async function loadApplications(offer) {
  if (applications[offer.id] !== undefined) return
  try {
    applications[offer.id] = await listOfferApplications(offer.id)
  } catch (error) {
    applications[offer.id] = []
    notify(`Impossible de charger les candidatures : ${error.message}`, true)
  }
}

// « Retirée » est le choix de l'étudiant : l'administration ne le propose pas.
const applicationStatusOptions = (item) =>
  APPLICATION_STATUSES.filter((status) => status.key !== 'retiree' || item.status === 'retiree')

async function updateApplication(item, status) {
  const before = item.status
  item.status = status
  savingApplication.value = item.id
  try {
    await setApplicationStatus(item.id, status)
    notify(`Suivi mis à jour : ${APPLICATION_STATUSES.find((entry) => entry.key === status)?.label}.`)
  } catch (error) {
    item.status = before
    notify(`Enregistrement impossible : ${error.message}`, true)
  } finally {
    savingApplication.value = null
  }
}

function loadPartners() {
  if (partners.value.length || partnersLoading) return partnersLoading
  partnersLoading = fetchPartnerInstitutions()
    .then((rows) => { partners.value = rows })
    .catch((error) => notify(`Liste des institutions indisponible : ${error.message}`, true))
    .finally(() => { partnersLoading = null })
  return partnersLoading
}

const partnerByName = (name) => {
  const wanted = String(name || '').trim().toLowerCase()
  return wanted ? partners.value.find((partner) => partner.name.toLowerCase() === wanted) : null
}

async function linkInstitution(offer) {
  const partner = partnerByName(linkDrafts[offer.id])
  if (!partner) return
  savingId.value = offer.id
  try {
    Object.assign(offer, await linkOfferInstitution(offer.id, partner))
    linkDrafts[offer.id] = ''
    notify(`« ${offer.title} » est rattachée à ${partner.name}.`)
  } catch (error) {
    notify(`Rattachement impossible : ${error.message}`, true)
  } finally {
    savingId.value = null
  }
}

onMounted(load)
</script>

<style scoped>
.jma { max-width: 1440px; margin: 0 auto; padding: 1rem 1rem 4rem; display: flex; flex-direction: column; gap: 1rem; color: #f7f9fc; }
.jma-heading { display: flex; align-items: flex-end; justify-content: space-between; gap: 2rem; padding: 1.5rem; background: linear-gradient(135deg, #071426, #0b213f); border-radius: 1rem; }
.jma-eyebrow { margin: 0 0 .45rem; color: #f3c300; font-size: .72rem; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; }
.jma-heading h1 { margin: 0; font-size: clamp(2.2rem, 4vw, 3.6rem); line-height: 1; letter-spacing: -.045em; color: #fff; }
.jma-copy { max-width: 68ch; margin: .9rem 0 0; color: rgba(255, 255, 255, .72); line-height: 1.6; }
.jma-heading__links { display: flex; flex-wrap: wrap; gap: .6rem; }
.jma-button { min-height: 44px; display: inline-flex; align-items: center; justify-content: center; gap: .5rem; padding: .6rem .95rem; color: #f7f9fc; background: #102c4e; border: 1px solid #294866; border-radius: .6rem; font: inherit; font-size: .84rem; font-weight: 700; text-decoration: none; cursor: pointer; }
.jma-button:disabled { opacity: .6; cursor: progress; }
.jma-button--primary { color: #0b213f; background: #f3c300; border-color: #f3c300; }
.jma-button--ghost { margin-left: auto; background: transparent; }
.jma-tabs { display: flex; gap: .4rem; padding: .4rem; background: #071426; border: 1px solid #294866; border-radius: .85rem; overflow-x: auto; }
.jma-tabs button { min-height: 44px; display: inline-flex; align-items: center; gap: .5rem; padding: .55rem .9rem; color: #aab8c9; background: transparent; border: 0; border-radius: .6rem; font: inherit; font-size: .84rem; font-weight: 600; white-space: nowrap; cursor: pointer; }
.jma-tabs button.active { color: #0b213f; background: #f3c300; }
.jma-tabs__count { min-width: 1.6rem; padding: .1rem .45rem; border-radius: 999px; background: rgba(255, 255, 255, .1); font-variant-numeric: tabular-nums; }
.jma-tabs button.active .jma-tabs__count { background: rgba(11, 33, 63, .14); }
.jma-notice { margin: 0; padding: .85rem 1rem; color: #c8f7d9; background: #123d31; border-radius: .7rem; font-size: .86rem; }
.jma-notice--error { color: #ffc7c7; background: #3a1c27; }
.jma-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 460px), 1fr)); gap: 1rem; }
.jma-card { display: flex; flex-direction: column; gap: 1rem; padding: 1.25rem; background: #102c4e; border: 1px solid #294866; border-radius: 1rem; box-shadow: 0 12px 35px rgba(2, 10, 22, .2); }
.jma-card__top { display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem; }
.jma-card__inst { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin: 0; color: #aab8c9; font-size: .82rem; font-weight: 600; }
.jma-card h2 { margin: .3rem 0 0; font-size: 1.15rem; line-height: 1.3; overflow-wrap: anywhere; }
.jma-card__meta { margin: .25rem 0 0; color: #aab8c9; font-size: .74rem; }
.jma-badge { padding: .15rem .5rem; border-radius: 999px; font-size: .66rem; font-weight: 700; }
.jma-badge--partner { color: #0b213f; background: #f3c300; }
.jma-badge--other { color: #d4deea; border: 1px solid #294866; }
.jma-status { flex: 0 0 auto; padding: .3rem .6rem; border-radius: 999px; font-size: .68rem; font-weight: 700; white-space: nowrap; }
.jma-status--pending { color: #0b213f; background: #f3c300; }
.jma-status--published { color: #12613b; background: #def5e8; }
.jma-status--expired, .jma-status--archived { color: #d4deea; background: #071426; border: 1px solid #294866; }
.jma-status--rejected { color: #8a2424; background: #ffe5e5; }
.jma-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; margin: 0; }
.jma-facts div { min-width: 0; }
.jma-facts dt { color: #aab8c9; font-size: .68rem; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; }
.jma-facts dd { margin: .2rem 0 0; font-size: .88rem; overflow-wrap: anywhere; }
.jma-facts a { color: #f3c300; }
.jma-card__text { margin: 0; padding: .85rem 1rem; color: #e6edf5; background: #0b213f; border-radius: .7rem; font-size: .86rem; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
.jma-note { display: flex; flex-direction: column; gap: .4rem; font-size: .72rem; font-weight: 700; }
.jma-note textarea { width: 100%; min-height: 44px; padding: .65rem .72rem; color: #f7f9fc; background: #071426; border: 1px solid #294866; border-radius: .55rem; font: inherit; font-size: 16px; line-height: 1.5; resize: vertical; color-scheme: dark; box-sizing: border-box; }
.jma-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; margin-top: auto; }
.jma-empty { display: grid; place-items: center; gap: .4rem; padding: 3rem 1rem; color: #aab8c9; background: #102c4e; border: 1px solid #294866; border-radius: 1rem; text-align: center; }
.jma-empty > i { color: #f3c300; font-size: 2rem; }
.jma-empty h2 { margin: .5rem 0 0; color: #f7f9fc; font-size: 1.1rem; }
.jma-empty p { margin: 0; font-size: .84rem; }
.jma-apps { padding: .75rem 1rem; background: #0b213f; border-radius: .7rem; }
.jma-apps summary { min-height: 44px; display: flex; align-items: center; font-weight: 700; cursor: pointer; }
.jma-apps__hint { margin: 0; color: #aab8c9; font-size: .84rem; }
.jma-apps__list { list-style: none; margin: .5rem 0 0; padding: 0; display: flex; flex-direction: column; gap: .75rem; }
.jma-apps__item { display: flex; flex-direction: column; gap: .5rem; padding-top: .75rem; border-top: 1px solid #294866; }
.jma-apps__who { display: flex; flex-wrap: wrap; align-items: baseline; gap: .25rem .75rem; font-size: .88rem; }
.jma-apps__who a { color: #f3c300; overflow-wrap: anywhere; }
.jma-apps__when { flex-basis: 100%; color: #aab8c9; font-size: .74rem; }
.jma-apps__message { margin: 0; color: #e6edf5; font-size: .86rem; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
.jma-apps__status { display: flex; align-items: center; gap: .6rem; font-size: .74rem; font-weight: 700; color: #aab8c9; }
.jma-apps__status select, .jma-link input {
  min-height: 44px; padding: 0 .7rem; color: #f7f9fc; background: #071426; border: 1px solid #294866; border-radius: .55rem;
  font: inherit; font-size: 16px; color-scheme: dark; box-sizing: border-box;
}
.jma-link { display: flex; flex-direction: column; gap: .4rem; font-size: .72rem; font-weight: 700; }
.jma-link__row { display: flex; flex-wrap: wrap; gap: .6rem; }
.jma-link input { flex: 1 1 220px; min-width: 0; }
.jma :is(button, a, textarea, select, input, summary):focus-visible { outline: 3px solid #f3c300; outline-offset: 2px; }
@media (max-width: 680px) {
  .jma { padding-inline: 0; }
  .jma-heading { align-items: stretch; flex-direction: column; }
  .jma-facts { grid-template-columns: 1fr; }
  .jma-button { flex: 1 1 auto; }
  .jma-button--ghost { margin-left: 0; }
}
</style>
