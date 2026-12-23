// Mots qui ne distinguent pas une institution d'une autre dans les libellés saisis à la main.
const IGNORED_WORDS = new Set([
  'a', 'ag', 'd', 'de', 'der', 'des', 'du', 'dpt', 'et', 'gmbh', 'im', 'l', 'la', 'le', 'les',
  'physiotherapie', 'sa', 'sarl', 'service', 'site', 'soins'
])

const toId = (value) => String(value ?? '').trim()

const toWords = (value) => new Set(
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map(word => (word === 'saint' ? 'st' : word))
    .filter(word => word && !IGNORED_WORDS.has(word))
)

const includesAll = (container, words) => [...words].every(word => container.has(word))

/**
 * Compare le libellé d'institution d'un praticien (texte libre) au nom officiel :
 * « HVS - Hôpital du Valais - Site de Martigny » = « Hôpital du Valais (HVS) - site de Martigny ».
 */
export function isPraticienOfInstitution(praticien, institutionName) {
  const official = toWords(institutionName)
  const written = toWords(praticien?.institution)
  if (official.size === 0 || written.size === 0) return false

  const writtenWithLocality = new Set([...written, ...toWords(praticien?.localite)])
  return includesAll(writtenWithLocality, official) || (written.size > 1 && includesAll(official, written))
}

/**
 * Praticiens formateurs de l'institution d'une place : ceux de la place d'abord,
 * puis ceux des autres places de l'institution et ceux dont la fiche la mentionne.
 */
export function getInstitutionPraticiens({ place, places = [], praticiens = [] } = {}) {
  if (!place) return []

  const idsOf = (source) => (Array.isArray(source?.praticiensFormateurs) ? source.praticiensFormateurs : []).map(toId)
  const placeIds = new Set(idsOf(place))
  const siblings = place.InstitutionId ? places.filter(other => other.InstitutionId === place.InstitutionId) : []
  const institutionIds = new Set(siblings.flatMap(idsOf))

  const ofPlace = praticiens.filter(praticien => placeIds.has(toId(praticien.id)))
  const ofInstitution = praticiens.filter(praticien => !placeIds.has(toId(praticien.id)) && (
    institutionIds.has(toId(praticien.id)) || isPraticienOfInstitution(praticien, place.InstitutionName)
  ))

  return [...ofPlace, ...ofInstitution]
}
