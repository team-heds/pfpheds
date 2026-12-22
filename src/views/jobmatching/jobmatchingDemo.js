// Données d'exemple de la homepage jobmatching : affichées seulement si les offres réelles
// (table public.jobmatching_offers) ne peuvent pas être chargées, par exemple en local avant
// la migration 20261221130000_jobmatching_offers.sql.

export const DOMAINS = [
  {
    label: 'Musculo-squelettique',
    count: 7,
    icon: 'M8 3c2 2 2 4 0 6s-2 4 0 6 2 4 0 6M16 3c-2 2-2 4 0 6s2 4 0 6-2 4 0 6',
  },
  {
    label: 'Neuro-gériatrie',
    count: 4,
    icon: 'M12 4a5 5 0 0 0-5 5c-2 .5-3 2-3 4a4 4 0 0 0 4 4h1v3M12 4a5 5 0 0 1 5 5c2 .5 3 2 3 4a4 4 0 0 1-4 4h-1v3M12 4v16',
  },
  { label: 'Soins aigus', count: 3, icon: 'M3 12h4l2-5 4 10 2-5h6' },
  { label: 'Réadaptation', count: 5, icon: 'M13 4a2 2 0 1 1 0 .01M9 21l2-6 3 2v4M7 12l3-3 3 1 2 3h3' },
  { label: 'Ambulatoire', count: 6, icon: 'M4 20V9l8-5 8 5v11M10 20v-5h4v5' },
  { label: 'Pédiatrie', count: 2, icon: 'M12 6a2.5 2.5 0 1 1 0 .01M8 21l1-7-3-3M16 21l-1-7 3-3M9 11h6' },
]

export const OFFER_TYPES = ['Emploi', 'Remplacement', 'Job d’été']
export const PARTNER_STATUSES = ['Partenaire HEdS', 'Non partenaire']

// Total affiché tant qu'aucun domaine n'est choisi (somme des compteurs ci-dessus).
export const TOTAL_OFFERS = DOMAINS.reduce((sum, domain) => sum + domain.count, 0)

export const OFFERS = [
  {
    id: 'demo-1',
    until: '31 janv.',
    closingSoon: true,
    institution: 'Hôpital régional · Martigny',
    title: 'Remplacement congé maternité',
    domain: 'Soins aigus',
    type: 'Remplacement',
    partner: true,
    rate: '6 mois · 100\u00a0%',
    place: 'Martigny (VS)',
  },
  {
    id: 'demo-2',
    until: '31 janv.',
    closingSoon: true,
    institution: 'Cabinet de physiothérapie · Sion',
    title: 'Physiothérapeute 80\u2011100\u00a0%',
    domain: 'Musculo-squelettique',
    type: 'Emploi',
    partner: true,
    rate: 'CDI · 80–100\u00a0%',
    place: 'Sion (VS)',
  },
  {
    id: 'demo-3',
    until: '12 févr.',
    institution: 'Centre de réadaptation · Lavaux',
    title: 'Physio en neuro-réadaptation',
    domain: 'Neuro-gériatrie',
    type: 'Emploi',
    partner: false,
    rate: 'CDI · 90\u00a0%',
    place: 'Lavaux (VD)',
  },
  {
    id: 'demo-4',
    until: '15 févr.',
    institution: 'Clinique ambulatoire · Genève',
    title: 'Remplacement été 2027',
    domain: 'Ambulatoire',
    type: 'Remplacement',
    partner: false,
    rate: '3 mois · 100\u00a0%',
    place: 'Genève (GE)',
  },
  {
    id: 'demo-5',
    until: '28 févr.',
    institution: 'Clinique de réadaptation · Valais central',
    title: 'Physio en réadaptation cardiaque',
    domain: 'Réadaptation',
    type: 'Emploi',
    partner: true,
    rate: 'CDI · 100\u00a0%',
    place: 'Valais central',
  },
  {
    id: 'demo-6',
    until: '10 mars',
    institution: 'Cabinet pédiatrique · Fribourg',
    title: 'Physiothérapeute pédiatrie 60\u00a0%',
    domain: 'Pédiatrie',
    type: 'Emploi',
    partner: false,
    rate: 'CDI · 60\u00a0%',
    place: 'Fribourg (FR)',
  },
  {
    id: 'demo-7',
    until: '30 avr.',
    institution: 'EMS · Monthey',
    title: 'Job d’été en gériatrie',
    domain: 'Neuro-gériatrie',
    type: 'Job d’été',
    partner: true,
    rate: '2 mois · 50–100\u00a0%',
    place: 'Monthey (VS)',
  },
]

export const INSTITUTION_STEPS = [
  { n: 1, title: 'Choisissez votre institution', text: 'Dans la liste des partenaires HEdS, ou indiquez son nom. Sans compte.' },
  { n: 2, title: 'Décrivez la place', text: 'Type, domaine, taux et date limite : trois minutes suffisent.' },
  { n: 3, title: 'La HEdS valide', text: 'L’offre paraît après relecture, puis part toute seule à sa date limite.' },
]

export function filterOffers(offers, { domain = null, types = {}, statuses = {} } = {}) {
  return offers.filter((offer) => {
    if (domain && offer.domain !== domain) return false
    if (types[offer.type] === false) return false
    const status = offer.partner ? 'Partenaire HEdS' : 'Non partenaire'
    if (statuses[status] === false) return false
    return true
  })
}
