// Jobmatching : valeurs partagées par la homepage, le formulaire des institutions et l'admin.
// Les clés (« key ») sont celles de la table public.jobmatching_offers.

import { DOMAINS as DEMO_DOMAINS } from './jobmatchingDemo'

const DOMAIN_KEYS = {
  'Musculo-squelettique': 'musculo',
  'Neuro-gériatrie': 'neuro_geriatrie',
  'Soins aigus': 'soins_aigus',
  'Réadaptation': 'readaptation',
  'Ambulatoire': 'ambulatoire',
  'Pédiatrie': 'pediatrie',
}

export const DOMAIN_OPTIONS = DEMO_DOMAINS.map((domain) => ({
  key: DOMAIN_KEYS[domain.label],
  label: domain.label,
  icon: domain.icon,
}))

export const OFFER_TYPE_OPTIONS = [
  { key: 'emploi', label: 'Emploi' },
  { key: 'remplacement', label: 'Remplacement' },
  { key: 'job_ete', label: 'Job d’été' },
]

export const APPLICATION_MODES = [
  { key: 'plateforme', label: 'Sur hedsvs', hint: 'Les étudiant·es postulent avec leur compte HEdS ; vous recevez les candidatures.' },
  { key: 'email', label: 'Par e-mail', hint: 'Votre adresse de contact est affichée sur l’offre.' },
  { key: 'lien', label: 'Sur votre site', hint: 'Le bouton « Postuler » renvoie vers votre page d’annonce.' },
]

export const CANTONS = [
  ['VS', 'Valais'], ['VD', 'Vaud'], ['GE', 'Genève'], ['FR', 'Fribourg'], ['NE', 'Neuchâtel'], ['JU', 'Jura'],
  ['BE', 'Berne'], ['TI', 'Tessin'], ['ZH', 'Zurich'], ['BS', 'Bâle-Ville'], ['BL', 'Bâle-Campagne'],
  ['AG', 'Argovie'], ['LU', 'Lucerne'], ['SO', 'Soleure'], ['SG', 'Saint-Gall'], ['GR', 'Grisons'],
  ['TG', 'Thurgovie'], ['SZ', 'Schwytz'], ['ZG', 'Zoug'], ['UR', 'Uri'], ['OW', 'Obwald'], ['NW', 'Nidwald'],
  ['GL', 'Glaris'], ['SH', 'Schaffhouse'], ['AR', 'Appenzell Rh.-Ext.'], ['AI', 'Appenzell Rh.-Int.'],
].map(([key, label]) => ({ key, label }))

export const OFFER_STATUSES = [
  { key: 'pending', label: 'À valider' },
  { key: 'published', label: 'Publiée' },
  { key: 'rejected', label: 'Refusée' },
  { key: 'archived', label: 'Archivée' },
]

const label = (options, key) => options.find((option) => option.key === key)?.label || key
export const domainLabel = (key) => label(DOMAIN_OPTIONS, key)
export const offerTypeLabel = (key) => label(OFFER_TYPE_OPTIONS, key)
export const offerStatusLabel = (key) => label(OFFER_STATUSES, key)

const DAY = 24 * 60 * 60 * 1000
const toUtcDay = (iso) => {
  const [year, month, day] = String(iso).split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

/** Date du jour à Zurich, au format AAAA-MM-JJ. */
export function zurichToday(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Zurich' }).format(now)
}

export function daysUntil(deadline, today = zurichToday()) {
  return Math.round((toUtcDay(deadline) - toUtcDay(today)) / DAY)
}

export function formatShortDate(iso) {
  return new Intl.DateTimeFormat('fr-CH', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    .format(new Date(toUtcDay(iso)))
}

export function formatLongDate(iso) {
  return new Intl.DateTimeFormat('fr-CH', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(toUtcDay(iso)))
}

/** Transforme une ligne de jobmatching_public_offers() en carte de la homepage. */
export function toOfferCard(row, today = zurichToday()) {
  const remaining = daysUntil(row.deadline, today)
  const rate = [row.duration, row.workload].filter(Boolean).join(' · ')
  return {
    id: row.id,
    until: formatShortDate(row.deadline),
    deadline: row.deadline,
    daysLeft: remaining,
    closingSoon: remaining <= 7,
    institution: row.institution_name,
    title: row.title,
    domain: domainLabel(row.domain),
    type: offerTypeLabel(row.offer_type),
    partner: Boolean(row.is_partner),
    rate: rate || offerTypeLabel(row.offer_type),
    place: `${row.locality} (${row.canton})`,
    description: row.description || '',
    startsOn: row.starts_on || null,
    applicationMode: row.application_mode,
    contactEmail: row.contact_email || null,
    applyUrl: row.apply_url || null,
  }
}

/** Compteurs par domaine pour les tuiles de la homepage. */
export function countByDomain(offers) {
  return DOMAIN_OPTIONS.map((domain) => ({
    ...domain,
    count: offers.filter((offer) => offer.domain === domain.label).length,
  }))
}

/** Date limite la plus lointaine acceptée par le formulaire (douze mois). */
export function maxDeadline(today = zurichToday()) {
  const limit = new Date(toUtcDay(today) + 365 * DAY)
  return limit.toISOString().slice(0, 10)
}
