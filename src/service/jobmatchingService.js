import { supabase } from '@/supabase'

const TABLE = 'jobmatching_offers'

// Fonction absente tant que la migration 20261222110000 n'est pas appliquée.
const isMissingFunction = (error) => ['PGRST202', '42883'].includes(error?.code) || error?.status === 404

/** Offres publiées et non échues (visiteur sans compte ou étudiant), avec leur fiche non partenaire. */
export async function fetchPublicOffers() {
  const { data, error } = await supabase.rpc('jobmatching_open_offers')
  if (!error) return data || []
  if (!isMissingFunction(error)) throw error
  const fallback = await supabase.rpc('jobmatching_public_offers')
  if (fallback.error) throw fallback.error
  return fallback.data || []
}

/**
 * Institutions proposées dans le formulaire : partenaires HEdS et fiches non partenaires déjà
 * validées (nom, lieu et statut seulement).
 */
export async function fetchInstitutionChoices() {
  const { data, error } = await supabase.rpc('jobmatching_institution_choices')
  if (!error) return data || []
  if (!isMissingFunction(error)) throw error
  return (await fetchPartnerInstitutions()).map((row) => ({ ...row, is_partner: true }))
}

// Fiches non partenaires --------------------------------------------------------------------

const EXTERNAL_TABLE = 'jobmatching_institutions'
const EXTERNAL_COLUMNS = 'id, name, locality, canton, website, created_at'

/** Fiches non partenaires (comptes connectés) ; liste vide si la table n'existe pas encore. */
export async function fetchExternalInstitutions() {
  const { data, error } = await supabase.from(EXTERNAL_TABLE).select(EXTERNAL_COLUMNS).order('name')
  if (error) {
    if (['42P01', 'PGRST205'].includes(error.code) || error.status === 404) return []
    throw error
  }
  return data || []
}

export async function fetchExternalInstitution(id) {
  const { data, error } = await supabase.from(EXTERNAL_TABLE).select(EXTERNAL_COLUMNS).eq('id', id).maybeSingle()
  if (error) throw error
  return data
}

/** Correction d'une fiche (administration). */
export async function updateExternalInstitution(id, { name, locality, canton, website }) {
  const { data, error } = await supabase
    .from(EXTERNAL_TABLE)
    .update({
      name: name?.trim(),
      locality: locality?.trim() || null,
      canton: canton?.trim().toUpperCase() || null,
      website: website?.trim() || null,
    })
    .eq('id', id)
    .select(EXTERNAL_COLUMNS)
    .single()
  if (error) throw error
  return data
}

/** Suppression d'une fiche (administration) ; ses offres perdent seulement le lien. */
export async function deleteExternalInstitution(id) {
  const { error } = await supabase.from(EXTERNAL_TABLE).delete().eq('id', id)
  if (error) throw error
}

/** Institutions au nom proche (partenaires et fiches), pour éviter les doublons. */
export async function findSimilarInstitutions(name) {
  const { data, error } = await supabase.rpc('jobmatching_similar_institutions', { p_name: name })
  if (error) {
    if (isMissingFunction(error)) return []
    throw error
  }
  return data || []
}

/** Institutions partenaires proposées dans le formulaire (nom et lieu seulement). */
export async function fetchPartnerInstitutions() {
  const { data, error } = await supabase.rpc('jobmatching_partner_institutions')
  if (error) throw error
  return data || []
}

/** Dépôt d'une offre depuis la page publique ; elle attend ensuite la validation. */
export async function submitOffer(offer) {
  const { error } = await supabase.rpc('submit_jobmatching_offer', { p_offer: offer })
  if (error) throw error
}

/** Candidature d'un étudiant connecté. */
export async function applyToOffer(offerId, message) {
  const { data, error } = await supabase.rpc('apply_jobmatching_offer', { p_offer_id: offerId, p_message: message || null })
  if (error) throw error
  return data
}

// Espace étudiant ----------------------------------------------------------------------------

const ownIds = async (table) => {
  const { data, error } = await supabase.from(table).select('offer_id')
  if (error) throw error
  return new Set((data || []).map((row) => row.offer_id))
}

/** Offres déjà aimées, écartées ou postulées par l'étudiant connecté (identifiants). */
export async function fetchMyChoices() {
  const [favorites, dismissed, applied] = await Promise.all([
    ownIds('jobmatching_favorites'),
    ownIds('jobmatching_dismissals'),
    (async () => {
      const { data, error } = await supabase.from('jobmatching_applications').select('offer_id, status')
      if (error) throw error
      return new Set((data || []).filter((row) => row.status !== 'retiree').map((row) => row.offer_id))
    })(),
  ])
  return { favorites, dismissed, applied }
}

export async function fetchMyApplications() {
  const { data, error } = await supabase.rpc('jobmatching_my_applications')
  if (error) throw error
  return data || []
}

export async function fetchMyFavorites() {
  const { data, error } = await supabase.rpc('jobmatching_my_favorites')
  if (error) throw error
  return data || []
}

export async function withdrawApplication(applicationId) {
  const { data, error } = await supabase.rpc('withdraw_jobmatching_application', { p_application_id: applicationId })
  if (error) throw error
  return Boolean(data)
}

export async function addFavorite(offerId) {
  const { error } = await supabase.from('jobmatching_favorites').upsert({ offer_id: offerId }, { onConflict: 'user_id,offer_id', ignoreDuplicates: true })
  if (error) throw error
}

export async function removeFavorite(offerId) {
  const { error } = await supabase.from('jobmatching_favorites').delete().eq('offer_id', offerId)
  if (error) throw error
}

export async function dismissOffer(offerId) {
  const { error } = await supabase.from('jobmatching_dismissals').upsert({ offer_id: offerId }, { onConflict: 'user_id,offer_id', ignoreDuplicates: true })
  if (error) throw error
}

export async function undoDismiss(offerId) {
  const { error } = await supabase.from('jobmatching_dismissals').delete().eq('offer_id', offerId)
  if (error) throw error
}

/** Remet toutes les offres écartées dans la pile du matching. */
export async function clearDismissals() {
  const { error } = await supabase.from('jobmatching_dismissals').delete().not('offer_id', 'is', null)
  if (error) throw error
}

export async function fetchMyPreferences() {
  const { data, error } = await supabase.rpc('jobmatching_my_preferences')
  if (error) throw error
  const row = Array.isArray(data) ? data[0] : data
  return {
    cantons: row?.cantons || [],
    languages: row?.languages || [],
    domains: row?.domains || [],
    offerTypes: row?.offer_types || [],
    saved: Boolean(row?.saved),
  }
}

export async function saveMyPreferences({ cantons, languages, domains, offerTypes }, userId) {
  const { error } = await supabase.from('jobmatching_preferences').upsert(
    { user_id: userId, cantons, languages, domains, offer_types: offerTypes },
    { onConflict: 'user_id' },
  )
  if (error) throw error
}

// Administration -----------------------------------------------------------------------------

export async function listOffersForReview() {
  const { data, error } = await supabase
    .from(TABLE)
    .select('*, applications:jobmatching_applications(count), external:jobmatching_institutions(id, name)')
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) throw error
  return (data || []).map((row) => ({ ...row, applicationsCount: row.applications?.[0]?.count || 0 }))
}

export async function reviewOffer(id, { status, reviewNote, deadline }, userId) {
  const payload = { reviewed_by: userId || null, reviewed_at: new Date().toISOString() }
  if (status !== undefined) payload.status = status
  if (reviewNote !== undefined) payload.review_note = reviewNote?.trim() || null
  if (deadline !== undefined) payload.deadline = deadline
  const { data, error } = await supabase.from(TABLE).update(payload).eq('id', id).select('*, external:jobmatching_institutions(id, name)').single()
  if (error) throw error
  return data
}

/** Candidatures d'une offre (nom, e-mail et classe de l'étudiant). */
export async function listOfferApplications(offerId) {
  const { data, error } = await supabase.rpc('jobmatching_offer_applications', { p_offer_id: offerId })
  if (error) throw error
  return data || []
}

export async function setApplicationStatus(applicationId, status) {
  const { error } = await supabase.from('jobmatching_applications').update({ status }).eq('id', applicationId)
  if (error) throw error
}

/** Rattache une offre saisie à la main à une institution partenaire existante. */
export async function linkOfferInstitution(offerId, institution) {
  const payload = institution
    ? { institution_id: institution.id, institution_name: institution.name, external_institution_id: null }
    : { institution_id: null }
  const { data, error } = await supabase.from(TABLE).update(payload).eq('id', offerId).select('*').single()
  if (error) throw error
  return data
}

/** Rattache une offre hors liste à une fiche non partenaire existante. */
export async function linkOfferExternal(offerId, external) {
  const { data, error } = await supabase
    .from(TABLE)
    .update({ external_institution_id: external.id, institution_name: external.name, institution_id: null })
    .eq('id', offerId)
    .select('*, external:jobmatching_institutions(id, name)')
    .single()
  if (error) throw error
  return data
}

/** Nombre d'offres à valider ; 0 si la table n'est pas encore disponible. */
export async function countPendingOffers() {
  const { count, error } = await supabase.from(TABLE).select('id', { count: 'exact', head: true }).eq('status', 'pending')
  if (error) {
    console.warn('[Jobmatching] Offres à valider indisponibles.', error)
    return 0
  }
  return count || 0
}

/** Message lisible pour une erreur renvoyée par les fonctions Supabase. */
export function jobmatchingErrorMessage(error) {
  if (!error) return ''
  if (['22023', 'P0001', '23505', '42501'].includes(error.code) && error.message) return error.message
  return 'L’envoi a échoué. Vérifiez votre connexion et réessayez ; si le problème continue, écrivez-nous.'
}
