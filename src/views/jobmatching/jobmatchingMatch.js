// Jobmatching : ordre des offres dans le matching (une carte à la fois).
//
// Les offres déjà aimées, écartées ou postulées ne reviennent pas. Les autres sont classées
// selon les critères de l'étudiant (canton, langue, domaine, type d'offre), puis par date
// limite la plus proche. Un critère laissé vide ne pèse ni pour ni contre.

import { cantonLabel, daysUntil, zurichToday } from './jobmatchingCatalog'

const CANTON_LANGUAGES = {
  GE: ['fr'], VD: ['fr'], NE: ['fr'], JU: ['fr'],
  VS: ['fr', 'de'], FR: ['fr', 'de'], BE: ['de', 'fr'],
  TI: ['it'], GR: ['de', 'it'],
}

/** Langues de travail d'une offre : celle de l'institution partenaire, sinon celles du canton. */
export function offerLanguages(offer) {
  const declared = String(offer.language || '').toLowerCase()
  const fromInstitution = [
    /fr/.test(declared) && 'fr',
    /(de|all)/.test(declared) && 'de',
    /it/.test(declared) && 'it',
    /(en|ang)/.test(declared) && 'en',
  ].filter(Boolean)
  if (fromInstitution.length) return fromInstitution
  return CANTON_LANGUAGES[offer.canton] || ['de']
}

const WEIGHTS = { canton: 40, domain: 30, language: 20, type: 15 }

/**
 * Note d'une carte d'offre (toOfferCard) pour des critères donnés, avec les raisons affichées
 * sur la carte (« Dans ton canton », …).
 */
export function scoreOffer(offer, preferences = {}, today = zurichToday()) {
  const { cantons = [], languages = [], domains = [], offerTypes = [] } = preferences
  let score = 0
  const reasons = []

  if (cantons.length && cantons.includes(offer.canton)) {
    score += WEIGHTS.canton
    reasons.push(cantons.length === 1 ? 'Dans ton canton' : `En ${cantonLabel(offer.canton)}`)
  }
  if (domains.length && domains.includes(offer.domainKey)) {
    score += WEIGHTS.domain
    reasons.push('Ton domaine')
  }
  if (languages.length && offerLanguages(offer).some((language) => languages.includes(language))) {
    score += WEIGHTS.language
    reasons.push('Dans ta langue')
  }
  if (offerTypes.length && offerTypes.includes(offer.typeKey)) {
    score += WEIGHTS.type
  }

  const remaining = daysUntil(offer.deadline, today)
  if (remaining <= 14) score += 10
  else if (remaining <= 30) score += 5

  return { score, reasons }
}

/** Pile du matching : offres pas encore vues, les plus proches du profil d'abord. */
export function buildMatchQueue(offers, { preferences = {}, favorites, dismissed, applied, today = zurichToday() } = {}) {
  const skip = (set, id) => Boolean(set && set.has(id))
  return offers
    .filter((offer) => daysUntil(offer.deadline, today) >= 0)
    .filter((offer) => !skip(favorites, offer.id) && !skip(dismissed, offer.id) && !skip(applied, offer.id))
    .map((offer) => ({ ...offer, match: scoreOffer(offer, preferences, today) }))
    .sort((a, b) => b.match.score - a.match.score || a.deadline.localeCompare(b.deadline) || a.title.localeCompare(b.title))
}

/** Nombre de critères choisis, pour le libellé du bouton « Mes critères ». */
export function countCriteria(preferences = {}) {
  return ['cantons', 'languages', 'domains', 'offerTypes'].reduce(
    (total, key) => total + (preferences[key]?.length || 0),
    0,
  )
}
