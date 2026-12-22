// Aperçu du jobmatching sur le profil de l'étudiant : favoris encore ouverts et candidatures.
// Données de jobmatching_my_favorites() et jobmatching_my_applications(), toujours celles
// du compte connecté (auth.uid()) : personne d'autre, administration comprise, ne les voit.

import { daysUntil, formatShortDate } from './jobmatchingCatalog'

/** Favoris encore ouverts, la date limite la plus proche d'abord. */
export function openFavorites(favorites = []) {
  return favorites
    .filter((row) => row?.offer_open)
    .slice()
    .sort((a, b) => String(a.deadline).localeCompare(String(b.deadline)))
}

/** Candidatures en cours ou passées, sans celles que l'étudiant a retirées. */
export function activeApplicationsCount(applications = []) {
  return applications.filter((row) => row?.status && row.status !== 'retiree').length
}

export function favoriteLine(row, today) {
  const place = [row.locality, row.canton && `(${row.canton})`].filter(Boolean).join(' ')
  const remaining = row.deadline ? daysUntil(row.deadline, today) : null
  let deadline = ''
  if (remaining === 0) deadline = 'Dernier jour'
  else if (remaining === 1) deadline = 'Jusqu’à demain'
  else if (remaining !== null) deadline = `Jusqu’au ${formatShortDate(row.deadline)}`
  return {
    id: row.offer_id,
    title: row.title,
    institution: row.institution_name,
    place,
    deadline,
    soon: remaining !== null && remaining <= 7,
    link: { path: '/jobmatching', query: { offre: row.offer_id } },
  }
}

/** Phrase courte pour le lien du profil mobile. */
export function summaryDetail({ favorites = 0, applications = 0 } = {}) {
  const parts = []
  if (favorites) parts.push(`${favorites} favori${favorites > 1 ? 's' : ''} ouvert${favorites > 1 ? 's' : ''}`)
  if (applications) parts.push(`${applications} candidature${applications > 1 ? 's' : ''}`)
  return parts.length ? parts.join(' · ') : 'Offres d’emploi, matching et favoris'
}
