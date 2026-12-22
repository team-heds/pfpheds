// Fiches « non partenaire » du jobmatching dans la liste des institutions.
//
// Ces fiches viennent de public.jobmatching_institutions, jamais de public.institutions : elles
// ne servent qu'aux listes d'institutions et à leur page, pas aux stages ni à la carte.

/** Choix du statut dans la liste des institutions ('' = toutes). */
export const INSTITUTION_STATUS_OPTIONS = Object.freeze([
  { value: '', label: 'Toutes' },
  { value: 'partenaire', label: 'Partenaires HEdS' },
  { value: 'non-partenaire', label: 'Non partenaires' },
])

export const institutionStatusLabel = (value) =>
  INSTITUTION_STATUS_OPTIONS.find((option) => option.value === value)?.label || ''

/** Fiche non partenaire au format des institutions de la liste. */
export function toExternalListItem(row) {
  return {
    InstitutionId: row.id,
    id: row.id,
    Name: row.name || '',
    Locality: row.locality || '',
    Canton: row.canton || '',
    URL: row.website || '',
    Description: '',
    Language: '',
    external: true,
  }
}

/** Institutions affichées selon le statut choisi : partenaires, fiches non partenaires, ou les deux. */
export function withExternalInstitutions(partners = [], externals = [], status = '') {
  return [
    ...(status === 'non-partenaire' ? [] : partners),
    ...(status === 'partenaire' ? [] : externals.map(toExternalListItem)),
  ]
}

/** Adresse de la page d'une institution, partenaire ou non. */
export function institutionRoute(institution) {
  const id = institution?.InstitutionId ?? institution?.id
  if (id == null) return null
  return institution?.external
    ? { name: 'ExternalInstitutionView', params: { id: String(id) } }
    : { name: 'InstitutionView', params: { id } }
}
