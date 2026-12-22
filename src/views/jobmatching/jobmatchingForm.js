// Contrôle du formulaire public des institutions avant envoi. Supabase refait les mêmes
// vérifications (submit_jobmatching_offer) : ce contrôle sert à afficher les messages au bon champ.

import { CANTONS, DOMAIN_OPTIONS, OFFER_TYPE_OPTIONS } from './jobmatchingCatalog'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const length = (value) => String(value || '').trim().length

export function validateOfferForm(offer, { today, lastDeadline, partner }) {
  const errors = {}

  // « partner » : institution choisie dans la liste (partenaire ou fiche non partenaire validée).
  if (partner && !offer.institution_id && !offer.external_institution_id) {
    errors.institution = 'Choisissez votre institution dans la liste, ou indiquez son nom si elle n’y est pas.'
  }
  if (!partner && (length(offer.institution_name) < 2 || length(offer.institution_name) > 160)) {
    errors.institution_name = 'Indiquez le nom de l’institution.'
  }
  if (length(offer.locality) < 2) errors.locality = 'Indiquez le lieu de travail.'
  if (!CANTONS.some((canton) => canton.key === offer.canton)) errors.canton = 'Choisissez le canton.'

  if (length(offer.title) < 3) errors.title = 'Donnez un intitulé à la place (3 caractères au moins).'
  if (!OFFER_TYPE_OPTIONS.some((type) => type.key === offer.offer_type)) errors.offer_type = 'Choisissez le type.'
  if (!DOMAIN_OPTIONS.some((domain) => domain.key === offer.domain)) errors.domain = 'Choisissez le domaine.'

  if (!DATE.test(offer.deadline || '')) {
    errors.deadline = 'Indiquez jusqu’à quand l’offre reste ouverte.'
  } else if (offer.deadline < today || offer.deadline > lastDeadline) {
    errors.deadline = 'La date limite doit tomber dans les douze prochains mois.'
  }

  if (offer.application_mode === 'lien' && !/^https:\/\/\S+\.\S+/.test(String(offer.apply_url || '').trim())) {
    errors.apply_url = 'Indiquez l’adresse complète de l’annonce, commençant par https://'
  }

  if (length(offer.contact_name) < 2) errors.contact_name = 'Indiquez une personne de contact.'
  if (!EMAIL.test(String(offer.contact_email || '').trim())) errors.contact_email = 'Indiquez une adresse e-mail valide.'

  return errors
}
