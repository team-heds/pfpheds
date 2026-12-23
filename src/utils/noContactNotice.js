/**
 * Note « ne pas contacter l'institution » sur les places attribuées.
 *
 * Elle s'affiche dès que l'étudiant voit sa place et disparaît seule après deux
 * semaines. Le départ est `student_result_vote.assigned_at`, remis à jour quand
 * la place est publiée ou changée (et non `updated_at`, que toute correction du
 * praticien formateur ferait repartir).
 */
export const NO_CONTACT_DAYS = 14

/** Dernier jour (inclus) sans contact, ou null si la note n'a plus lieu d'être. */
export function noContactLastDay(assignedAt, now = new Date()) {
  if (!assignedAt) return null
  const start = new Date(assignedAt)
  if (Number.isNaN(start.getTime())) return null
  const lastDay = new Date(start.getFullYear(), start.getMonth(), start.getDate() + NO_CONTACT_DAYS)
  const end = new Date(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate() + 1)
  return now < end ? lastDay : null
}

/** Texte de la note, ou chaîne vide quand les deux semaines sont passées. */
export function noContactMessage(assignedAt, now = new Date()) {
  const lastDay = noContactLastDay(assignedAt, now)
  if (!lastDay) return ''
  const date = lastDay.toLocaleDateString('fr-CH', { day: 'numeric', month: 'long', year: 'numeric' })
  return `Ne pas contacter l’institution jusqu’au ${date} inclus.`
}
