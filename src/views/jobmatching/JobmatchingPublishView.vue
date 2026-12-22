<template>
  <div class="jm" :class="{ 'jm--dark': isDark }">
    <div class="jm-top">
      <JobmatchingHeader />

      <section class="jm-wrap jm-pub-hero">
        <p class="jm-pub-eyebrow">Institutions · sans compte</p>
        <h1 class="jm-pub-title">Publiez une <span class="jm-highlight">place</span> pour nos physios.</h1>
        <p class="jm-pub-lead">
          Partenaire de la HEdS ou non. Votre offre paraît après relecture par la HEdS, puis disparaît toute seule à sa date limite.
        </p>
      </section>
    </div>

    <main class="jm-wrap jm-pub">
      <section v-if="sent" class="jm-pub-card jm-pub-done" aria-live="polite">
        <span class="jm-step" aria-hidden="true">✓</span>
        <h2 class="jm-pub-card__title">Merci, votre offre est bien arrivée.</h2>
        <p class="jm-pub-text">
          La HEdS la relit avant de la publier sur jobmatching. Une fois publiée, elle restera en ligne
          jusqu’au {{ sentDeadline }}, puis disparaîtra d’elle-même.
        </p>
        <div class="jm-pub-actions">
          <button type="button" class="jm-btn jm-btn--yellow" @click="another">Publier une autre offre</button>
          <router-link to="/jobmatching" class="jm-btn jm-btn--outline">Voir les offres</router-link>
        </div>
      </section>

      <form v-else class="jm-pub-form" novalidate @submit.prevent="submit">
        <!-- 1. Institution -->
        <section class="jm-pub-card" role="group" aria-labelledby="jm-step-1">
          <h2 id="jm-step-1" class="jm-pub-card__title"><span class="jm-pub-num">1</span>Votre institution</h2>

          <template v-if="!otherInstitution">
            <div v-if="chosen" class="jm-chosen">
              <span v-if="chosen.is_partner !== false" class="jm-tag jm-tag--partner">Partenaire HEdS</span>
              <span v-else class="jm-tag">Non partenaire</span>
              <strong>{{ chosen.name }}</strong>
              <span v-if="chosen.locality" class="jm-pub-muted">{{ chosen.locality }}<template v-if="chosen.canton"> ({{ chosen.canton }})</template></span>
              <button type="button" class="jm-link" @click="clearInstitution">Changer</button>
            </div>
            <div v-else class="jm-field">
              <label for="jm-inst-search">Cherchez votre institution dans la liste</label>
              <input
                id="jm-inst-search"
                v-model="institutionSearch"
                type="search"
                autocomplete="off"
                placeholder="Ex. Hôpital du Valais, cabinet…"
                :aria-describedby="partnersError ? 'jm-inst-error' : undefined"
              />
              <p v-if="partnersLoading" class="jm-pub-muted" role="status">Chargement de la liste…</p>
              <p v-else-if="partnersError" id="jm-inst-error" class="jm-pub-error">{{ partnersError }}</p>
              <ul v-else-if="institutionSearch.trim().length >= 2" class="jm-results" aria-label="Institutions connues de la HEdS">
                <li v-for="institution in matches" :key="institution.id">
                  <button type="button" class="jm-result" @click="chooseInstitution(institution)">
                    <strong>{{ institution.name }}</strong>
                    <span>
                      <template v-if="institution.locality">{{ institution.locality }}<template v-if="institution.canton"> ({{ institution.canton }})</template></template>
                      <template v-if="institution.is_partner === false"><template v-if="institution.locality"> · </template>Non partenaire</template>
                    </span>
                  </button>
                </li>
                <li v-if="!matches.length" class="jm-pub-muted">Aucune institution à ce nom dans la liste.</li>
              </ul>
            </div>
            <button type="button" class="jm-link" @click="otherInstitution = true">Mon institution n’est pas dans la liste</button>
          </template>

          <template v-else>
            <div class="jm-field">
              <label for="jm-inst-name">Nom de l’institution</label>
              <input id="jm-inst-name" v-model="form.institution_name" type="text" maxlength="160" autocomplete="organization" required :aria-invalid="errors.institution_name ? 'true' : undefined" />
              <p v-if="errors.institution_name" class="jm-pub-error">{{ errors.institution_name }}</p>
            </div>
            <p v-if="partnersError" class="jm-pub-muted">{{ partnersError }}</p>
            <button v-else type="button" class="jm-link" @click="otherInstitution = false">Choisir dans la liste</button>
          </template>

          <div class="jm-row">
            <div class="jm-field">
              <label for="jm-locality">Lieu de travail</label>
              <input id="jm-locality" v-model="form.locality" type="text" maxlength="120" autocomplete="address-level2" placeholder="Ex. Sion" :aria-invalid="errors.locality ? 'true' : undefined" />
              <p v-if="errors.locality" class="jm-pub-error">{{ errors.locality }}</p>
            </div>
            <div class="jm-field">
              <label for="jm-canton">Canton</label>
              <select id="jm-canton" v-model="form.canton" :aria-invalid="errors.canton ? 'true' : undefined">
                <option value="" disabled>Choisir</option>
                <option v-for="canton in cantons" :key="canton.key" :value="canton.key">{{ canton.label }}</option>
              </select>
              <p v-if="errors.canton" class="jm-pub-error">{{ errors.canton }}</p>
            </div>
          </div>
        </section>

        <!-- 2. Offre -->
        <section class="jm-pub-card" role="group" aria-labelledby="jm-step-2">
          <h2 id="jm-step-2" class="jm-pub-card__title"><span class="jm-pub-num">2</span>La place</h2>

          <div class="jm-field">
            <label for="jm-title">Intitulé</label>
            <input id="jm-title" v-model="form.title" type="text" maxlength="140" placeholder="Ex. Physiothérapeute 80–100 %" :aria-invalid="errors.title ? 'true' : undefined" />
            <p v-if="errors.title" class="jm-pub-error">{{ errors.title }}</p>
          </div>

          <div class="jm-field" role="radiogroup" aria-labelledby="jm-type-label">
            <span id="jm-type-label" class="jm-field__label">Type</span>
            <div class="jm-chips">
              <label v-for="type in offerTypes" :key="type.key" class="jm-chip" :class="{ 'is-on': form.offer_type === type.key }">
                <input v-model="form.offer_type" type="radio" name="offer_type" :value="type.key" />
                {{ type.label }}
              </label>
            </div>
          </div>

          <div class="jm-row">
            <div class="jm-field">
              <label for="jm-domain">Domaine</label>
              <select id="jm-domain" v-model="form.domain" :aria-invalid="errors.domain ? 'true' : undefined">
                <option value="" disabled>Choisir</option>
                <option v-for="domain in domains" :key="domain.key" :value="domain.key">{{ domain.label }}</option>
              </select>
              <p v-if="errors.domain" class="jm-pub-error">{{ errors.domain }}</p>
            </div>
            <div class="jm-field">
              <label for="jm-workload">Taux <span class="jm-optional">facultatif</span></label>
              <input id="jm-workload" v-model="form.workload" type="text" maxlength="60" placeholder="Ex. 80–100 %" />
            </div>
          </div>

          <div class="jm-row">
            <div class="jm-field">
              <label for="jm-duration">Durée <span class="jm-optional">facultatif</span></label>
              <input id="jm-duration" v-model="form.duration" type="text" maxlength="60" placeholder="Ex. CDI, 6 mois, juillet–août" />
            </div>
            <div class="jm-field">
              <label for="jm-start">Entrée en fonction <span class="jm-optional">facultatif</span></label>
              <input id="jm-start" v-model="form.starts_on" type="date" />
            </div>
          </div>

          <div class="jm-field">
            <label for="jm-deadline">Date limite de l’offre</label>
            <input id="jm-deadline" v-model="form.deadline" type="date" :min="today" :max="lastDeadline" aria-describedby="jm-deadline-hint" :aria-invalid="errors.deadline ? 'true' : undefined" />
            <p id="jm-deadline-hint" class="jm-pub-muted">L’offre disparaît le lendemain. Douze mois au plus : republiez-la l’an prochain si besoin.</p>
            <p v-if="errors.deadline" class="jm-pub-error">{{ errors.deadline }}</p>
          </div>

          <div class="jm-field">
            <label for="jm-description">Description <span class="jm-optional">facultatif</span></label>
            <textarea id="jm-description" v-model="form.description" rows="5" maxlength="4000" placeholder="Missions, équipe, patientèle, ce que vous offrez…"></textarea>
          </div>
        </section>

        <!-- 3. Candidatures et contact -->
        <section class="jm-pub-card" role="group" aria-labelledby="jm-step-3">
          <h2 id="jm-step-3" class="jm-pub-card__title"><span class="jm-pub-num">3</span>Candidatures et contact</h2>

          <div class="jm-field" role="radiogroup" aria-labelledby="jm-mode-label">
            <span id="jm-mode-label" class="jm-field__label">Comment postuler&nbsp;?</span>
            <div class="jm-modes">
              <label v-for="mode in modes" :key="mode.key" class="jm-mode" :class="{ 'is-on': form.application_mode === mode.key }">
                <input v-model="form.application_mode" type="radio" name="application_mode" :value="mode.key" />
                <strong>{{ mode.label }}</strong>
                <span>{{ mode.hint }}</span>
              </label>
            </div>
          </div>

          <div v-if="form.application_mode === 'lien'" class="jm-field">
            <label for="jm-url">Adresse de votre annonce</label>
            <input id="jm-url" v-model="form.apply_url" type="url" maxlength="500" placeholder="https://…" :aria-invalid="errors.apply_url ? 'true' : undefined" />
            <p v-if="errors.apply_url" class="jm-pub-error">{{ errors.apply_url }}</p>
          </div>

          <div class="jm-row">
            <div class="jm-field">
              <label for="jm-contact">Personne de contact</label>
              <input id="jm-contact" v-model="form.contact_name" type="text" maxlength="120" autocomplete="name" :aria-invalid="errors.contact_name ? 'true' : undefined" />
              <p v-if="errors.contact_name" class="jm-pub-error">{{ errors.contact_name }}</p>
            </div>
            <div class="jm-field">
              <label for="jm-email">E-mail</label>
              <input id="jm-email" v-model="form.contact_email" type="email" maxlength="200" autocomplete="email" :aria-invalid="errors.contact_email ? 'true' : undefined" />
              <p v-if="errors.contact_email" class="jm-pub-error">{{ errors.contact_email }}</p>
            </div>
          </div>
          <div class="jm-field jm-field--half">
            <label for="jm-phone">Téléphone <span class="jm-optional">facultatif</span></label>
            <input id="jm-phone" v-model="form.contact_phone" type="tel" maxlength="40" autocomplete="tel" />
          </div>

          <!-- Champ piège pour les robots : invisible et ignoré par les personnes. -->
          <div class="jm-trap" aria-hidden="true">
            <label for="jm-website">Site web</label>
            <input id="jm-website" v-model="form.website" type="text" tabindex="-1" autocomplete="off" />
          </div>
        </section>

        <div class="jm-pub-submit">
          <p v-if="submitError" class="jm-pub-error jm-pub-error--box" role="alert">{{ submitError }}</p>
          <button type="submit" class="jm-btn jm-btn--yellow" :disabled="sending">{{ sending ? 'Envoi…' : 'Envoyer l’offre' }}</button>
          <p class="jm-pub-muted">Vos coordonnées servent seulement à la HEdS pour vous recontacter au sujet de l’offre.</p>
        </div>
      </form>
    </main>

    <footer class="jm-footer">
      <div class="jm-wrap jm-footer__inner">
        <p class="jm-signature">
          <span class="jm-signature__light">hes .</span>{{ ' ' }}<span class="jm-signature__bold">so healthy</span><span class="jm-signature__dot">.</span>
        </p>
        <p class="jm-small">Haute École de Santé · HES-SO Valais-Wallis · Filière physiothérapie</p>
      </div>
    </footer>
  </div>
</template>

<script setup>
import './jobmatching-fonts.css'
import './jobmatching-theme.css'
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import JobmatchingHeader from './JobmatchingHeader.vue'
import { useJobmatchingTheme } from './useJobmatchingTheme'
import {
  APPLICATION_MODES,
  CANTONS,
  DOMAIN_OPTIONS,
  OFFER_TYPE_OPTIONS,
  formatLongDate,
  maxDeadline,
  zurichToday,
} from './jobmatchingCatalog'
import { validateOfferForm } from './jobmatchingForm'
import { fetchInstitutionChoices, jobmatchingErrorMessage, submitOffer } from '@/service/jobmatchingService'

const route = useRoute()
const { isDark } = useJobmatchingTheme()

const cantons = CANTONS
const domains = DOMAIN_OPTIONS
const offerTypes = OFFER_TYPE_OPTIONS
const modes = APPLICATION_MODES
const today = zurichToday()
const lastDeadline = maxDeadline(today)

const emptyOffer = () => ({
  title: '',
  offer_type: 'emploi',
  domain: '',
  workload: '',
  duration: '',
  starts_on: '',
  deadline: '',
  description: '',
  application_mode: 'plateforme',
  apply_url: '',
  website: '',
})

const form = reactive({
  institution_name: '',
  locality: '',
  canton: '',
  contact_name: '',
  contact_email: '',
  contact_phone: '',
  ...emptyOffer(),
})

const partners = ref([])
const partnersLoading = ref(true)
const partnersError = ref('')
const institutionSearch = ref('')
const chosen = ref(null)
const otherInstitution = ref(route.query.institution === 'autre')
const errors = reactive({})
const submitError = ref('')
const sending = ref(false)
const sent = ref(false)
const sentDeadline = ref('')

const normalize = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

const matches = computed(() => {
  const words = normalize(institutionSearch.value).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return partners.value
    .filter((institution) => {
      const haystack = normalize(`${institution.name} ${institution.locality || ''}`)
      return words.every((word) => haystack.includes(word))
    })
    .slice(0, 8)
})

function chooseInstitution(institution) {
  chosen.value = institution
  if (!form.locality && institution.locality) form.locality = institution.locality
  if (!form.canton && institution.canton && cantons.some((canton) => canton.key === institution.canton.toUpperCase())) {
    form.canton = institution.canton.toUpperCase()
  }
  delete errors.institution
}

function clearInstitution() {
  chosen.value = null
  institutionSearch.value = ''
}

async function loadPartners() {
  partnersLoading.value = true
  try {
    partners.value = await fetchInstitutionChoices()
  } catch (error) {
    console.warn('[Jobmatching] Liste des institutions indisponible.', error)
    partnersError.value = 'La liste des institutions n’a pas pu être chargée. Indiquez le nom de votre institution à la main.'
    otherInstitution.value = true
  } finally {
    partnersLoading.value = false
  }
}

async function submit() {
  submitError.value = ''
  Object.keys(errors).forEach((key) => delete errors[key])
  const payload = {
    ...form,
    institution_id: otherInstitution.value || chosen.value?.is_partner === false ? null : chosen.value?.id || null,
    external_institution_id: !otherInstitution.value && chosen.value?.is_partner === false ? chosen.value.id : null,
    institution_name: otherInstitution.value ? form.institution_name : chosen.value?.name || '',
  }
  const found = validateOfferForm(payload, { today, lastDeadline, partner: !otherInstitution.value })
  Object.assign(errors, found)
  if (Object.keys(found).length) {
    submitError.value = found.institution || 'Merci de compléter les champs signalés.'
    return
  }

  sending.value = true
  try {
    await submitOffer(payload)
    sentDeadline.value = formatLongDate(form.deadline)
    sent.value = true
    window.scrollTo({ top: 0, behavior: 'smooth' })
  } catch (error) {
    submitError.value = jobmatchingErrorMessage(error)
  } finally {
    sending.value = false
  }
}

// Nouvelle offre pour la même institution : on garde l'institution, le lieu et le contact.
function another() {
  Object.assign(form, emptyOffer())
  sent.value = false
}

onMounted(() => {
  document.title = 'Publier une offre · jobmatching HEdS'
  loadPartners()
})
</script>

<style scoped>
.jm-pub-hero { padding-top: 56px; padding-bottom: 36px; display: flex; flex-direction: column; align-items: flex-start; gap: 14px; max-width: 900px; }
.jm-pub-eyebrow { font-size: 14px; font-weight: 700; color: var(--jm-soft); }
.jm-pub-title { font-family: var(--jm-display); font-weight: 900; font-size: clamp(38px, 5.2vw, 68px); line-height: 1; letter-spacing: -0.035em; text-wrap: balance; }
.jm-pub-lead { font-size: 18px; line-height: 1.55; color: var(--jm-muted); max-width: 640px; }

.jm-pub { padding-bottom: 72px; max-width: 900px; }
.jm-pub-form { display: flex; flex-direction: column; gap: 18px; }
.jm-pub-card {
  min-width: 0; margin: 0; display: flex; flex-direction: column; gap: 18px; padding: 28px;
  background: var(--jm-surface); border: 1px solid var(--jm-line); border-radius: 28px;
}
.jm-pub-card__title { display: flex; align-items: center; gap: 12px; margin: 0 0 4px; font-family: var(--jm-display); font-weight: 700; font-size: 24px; color: var(--jm-ink); }
.jm-pub-num { width: 36px; height: 36px; flex: 0 0 36px; border-radius: 999px; background: var(--jm-yellow); color: var(--jm-on-yellow); display: grid; place-items: center; font-family: var(--jm-display); font-weight: 900; font-size: 17px; }
.jm-step { width: 44px; height: 44px; border-radius: 999px; background: var(--jm-yellow); color: var(--jm-on-yellow); display: grid; place-items: center; font-weight: 900; font-size: 20px; }

.jm-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.jm-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.jm-field--half { max-width: calc(50% - 8px); }
.jm-field > label, .jm-field__label { font-size: 15px; font-weight: 700; color: var(--jm-ink); }
.jm-optional { margin-left: 4px; font-weight: 500; color: var(--jm-soft); }
.jm-field :is(input, select, textarea) {
  width: 100%; min-height: 48px; box-sizing: border-box; padding: 11px 14px; border: 1px solid var(--jm-line-strong); border-radius: 14px;
  background: var(--jm-bg); color: var(--jm-ink); font: inherit; font-size: 16px;
}
.jm-field textarea { resize: vertical; line-height: 1.5; }
.jm-field :is(input, select, textarea)::placeholder { color: var(--jm-placeholder); }
.jm-field :is(input, select, textarea):focus-visible { outline: 3px solid var(--jm-yellow); outline-offset: 2px; border-color: transparent; }
.jm-field [aria-invalid='true'] { border-color: #b3261e; }
.jm--dark .jm-field [aria-invalid='true'] { border-color: #ffb4ab; }

.jm-pub-muted { font-size: 14px; color: var(--jm-soft); }
.jm-pub-text { font-size: 17px; line-height: 1.55; color: var(--jm-muted); }
.jm-pub-error { font-size: 14px; font-weight: 500; color: #b3261e; }
.jm--dark .jm-pub-error { color: #ffb4ab; }
.jm-pub-error--box { padding: 12px 16px; border-radius: 14px; background: var(--jm-panel); }

.jm-link { align-self: flex-start; padding: 4px 0; border: 0; background: none; color: var(--jm-ink); font: inherit; font-size: 15px; font-weight: 700; text-decoration: underline; text-decoration-color: var(--jm-yellow); text-decoration-thickness: 2px; text-underline-offset: 4px; cursor: pointer; }
.jm-link:focus-visible { outline: 3px solid var(--jm-yellow); outline-offset: 3px; }

.jm-chosen { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; padding: 14px 16px; border-radius: 18px; background: var(--jm-panel); }
.jm-chosen strong { font-size: 17px; }
.jm-results { list-style: none; margin: 4px 0 0; padding: 6px; display: flex; flex-direction: column; gap: 2px; border: 1px solid var(--jm-line); border-radius: 16px; background: var(--jm-surface); }
.jm-results > li.jm-pub-muted { padding: 10px 12px; }
.jm-result { width: 100%; min-height: 48px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; padding: 10px 12px; border: 0; border-radius: 12px; background: transparent; color: var(--jm-ink); font: inherit; text-align: left; cursor: pointer; }
.jm-result span { font-size: 14px; color: var(--jm-soft); }
.jm-result:hover, .jm-result:focus-visible { background: var(--jm-panel); }
.jm-result:focus-visible { outline: 3px solid var(--jm-yellow); outline-offset: 0; }

.jm-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.jm-chip { position: relative; min-height: 44px; display: inline-flex; align-items: center; padding: 0 18px; border: 1px solid var(--jm-line-strong); border-radius: 999px; font-weight: 500; cursor: pointer; }
.jm-chip.is-on { background: var(--jm-yellow); border-color: var(--jm-yellow); color: var(--jm-on-yellow); font-weight: 700; }
.jm-chip input, .jm-mode input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
.jm-chip:has(input:focus-visible), .jm-mode:has(input:focus-visible) { outline: 3px solid var(--jm-yellow); outline-offset: 3px; }

.jm-modes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.jm-mode { position: relative; display: flex; flex-direction: column; gap: 6px; padding: 16px; border: 2px solid var(--jm-line); border-radius: 18px; cursor: pointer; }
.jm-mode strong { font-family: var(--jm-display); font-size: 17px; }
.jm-mode span { font-size: 14px; line-height: 1.4; color: var(--jm-soft); }
.jm-mode.is-on { border-color: var(--jm-yellow); background: var(--jm-panel); }

.jm-trap { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }

.jm-pub-submit { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; padding: 8px 4px 0; }
.jm-pub-submit .jm-btn, .jm-pub-actions .jm-btn { border: 0; font: inherit; font-weight: 700; cursor: pointer; }
.jm-pub-submit .jm-btn { min-height: 56px; padding: 0 34px; font-size: 18px; }
.jm-pub-submit .jm-btn:disabled { opacity: 0.6; cursor: progress; }
.jm-pub-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.jm-pub-actions .jm-btn--outline { background: transparent; border: 1px solid var(--jm-ink); }
.jm-pub-done { align-items: flex-start; }

.jm-highlight { background: var(--jm-yellow); color: var(--jm-on-yellow); border-radius: 14px; padding: 0 12px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }

@media (max-width: 720px) {
  .jm-row, .jm-modes { grid-template-columns: 1fr; }
  .jm-field--half { max-width: none; }
  .jm-pub-card { padding: 22px 18px; border-radius: 24px; }
  .jm-pub-submit .jm-btn { width: 100%; }
}
</style>
