/**
 * Publication des attributions de votation.
 *
 * Le tirage (run-algorithm / confirm-algorithm) enregistre les places avec le
 * statut « assigned » : elles ne deviennent visibles pour l'étudiant qu'une fois
 * publiées par un admin. Une attribution déjà publiée et inchangée (même place)
 * ne doit pas être repassée en « assigned » par un nouveau tirage, sinon elle
 * disparaît du profil de l'étudiant.
 */

const rowKey = (row) => `${row.user_id}|${row.pfp_type}|${row.year}`

/**
 * Retire des lignes à enregistrer celles qui correspondent à une attribution
 * déjà publiée sur la même place.
 *
 * @param {Array<object>} rows - lignes à upserter (user_id, pfp_type, year, assigned_place_id)
 * @param {Array<object>} existing - lignes existantes (user_id, pfp_type, year, assigned_place_id, status)
 * @returns {{ rows: Array<object>, keptPublished: Array<object> }}
 */
function keepPublishedAssignments(rows = [], existing = []) {
  const published = new Map()
  ;(existing || []).forEach((row) => {
    if (row && row.status === 'published') published.set(rowKey(row), row)
  })

  const kept = []
  const toSave = []
  ;(rows || []).forEach((row) => {
    const current = published.get(rowKey(row))
    if (current && String(current.assigned_place_id || '') === String(row.assigned_place_id || '')) {
      kept.push(row)
    } else {
      toSave.push(row)
    }
  })
  return { rows: toSave, keptPublished: kept }
}

/**
 * Charge les attributions existantes des lignes données puis applique
 * keepPublishedAssignments.
 */
async function filterOutPublishedAssignments(supabaseAdmin, rows = []) {
  if (!rows.length) return { rows, keptPublished: [] }
  const userIds = [...new Set(rows.map((r) => r.user_id).filter(Boolean))]
  const pfpTypes = [...new Set(rows.map((r) => r.pfp_type).filter(Boolean))]
  const years = [...new Set(rows.map((r) => r.year).filter(Boolean))]

  const { data, error } = await supabaseAdmin
    .from('student_result_vote')
    .select('user_id, pfp_type, year, assigned_place_id, status')
    .in('user_id', userIds)
    .in('pfp_type', pfpTypes)
    .in('year', years)
    .eq('status', 'published')

  if (error) throw error
  return keepPublishedAssignments(rows, data || [])
}

const isTruthyFlag = (value) => value === true || String(value).toLowerCase() === 'true'

/**
 * Un étudiant ne voit son attribution qu'une fois publiée, sauf si le stage
 * a déjà un résultat (réussi, échec, arrêt). Même règle que le profil et la RLS.
 */
function isStudentVisibleResult(row) {
  if (!row || !row.user_id) return false
  if (row.status === 'published') return true
  return isTruthyFlag(row.pfp_validee) || isTruthyFlag(row.pfp_echec) || isTruthyFlag(row.pfp_arret)
}

module.exports = { keepPublishedAssignments, filterOutPublishedAssignments, isStudentVisibleResult }
