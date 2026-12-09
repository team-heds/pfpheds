import { getAcademicYearKeys } from '@/domain/pfp/academicPeriod'
import { supabase } from '@/supabase'

const normalize = (value) => String(value ?? '').trim()

// En 1re année, la volée est coupée en deux groupes : chaque étudiant vote
// soit en PFP1A, soit en PFP1B, selon user_profiles.pfp_cohort.
const PFP1_GROUPS = new Set(['PFP1A', 'PFP1B'])

/**
 * Indique si une session PFP1A/PFP1B appartient à l'autre groupe que celui
 * de l'étudiant. Ne bloque jamais quand la cohorte est inconnue, ni pour les
 * autres PFP, ni pour une session prioritaire qui liste explicitement l'étudiant.
 */
export function isOtherPfp1Group(session, profile, userId = null) {
  const sessionPfp = normalize(session?.pfp_type).toUpperCase()
  const cohort = normalize(profile?.pfp_cohort).toUpperCase()
  if (!PFP1_GROUPS.has(sessionPfp) || !PFP1_GROUPS.has(cohort)) return false
  if (sessionPfp === cohort) return false

  const normalizedUserId = normalize(userId)
  if (
    normalizedUserId &&
    session?.is_priority &&
    Array.isArray(session.priority_user_ids) &&
    session.priority_user_ids.map(normalize).includes(normalizedUserId)
  ) {
    return false
  }
  return true
}

export function findExistingCampaignAssignment(rows, { userId, pfpType, year }) {
  const academicYears = new Set(getAcademicYearKeys(year).map(normalize))
  const normalizedUserId = normalize(userId)
  const normalizedPfpType = normalize(pfpType).toUpperCase()

  return (Array.isArray(rows) ? rows : []).find((row) => (
    normalize(row?.user_id) === normalizedUserId &&
    normalize(row?.pfp_type).toUpperCase() === normalizedPfpType &&
    academicYears.has(normalize(row?.year)) &&
    Boolean(normalize(row?.assigned_place_id))
  )) || null
}

export async function getExistingCampaignAssignment({ userId, pfpType, year }) {
  if (!userId || !pfpType || !year) return null

  const { data, error } = await supabase
    .from('student_result_vote')
    .select(
      'id,user_id,pfp_type,year,assigned_place_id,assigned_place_name,assigned_institution_name,status'
    )
    .eq('user_id', userId)
    .eq('pfp_type', pfpType)
    .not('assigned_place_id', 'is', null)

  if (error) throw error
  return findExistingCampaignAssignment(data, { userId, pfpType, year })
}

export async function removeAssignedCampaigns(userId, sessions) {
  const candidates = Array.isArray(sessions) ? sessions : []
  if (!userId || candidates.length === 0) return candidates

  const { data, error } = await supabase
    .from('student_result_vote')
    .select('user_id,pfp_type,year,assigned_place_id')
    .eq('user_id', userId)
    .not('assigned_place_id', 'is', null)

  if (error) throw error

  return candidates.filter((session) => !findExistingCampaignAssignment(data, {
    userId,
    pfpType: session.pfp_type,
    year: session.year
  }))
}
