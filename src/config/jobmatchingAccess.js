import { hasAdminNavigationAccess } from '@/utils/userAudience'

// Ouverture du jobmatching au public. Fermé par défaut : seule l'administration y accède
// (validation des offres, essais). « true » l'ouvre à tous, sans toucher au code :
//   VITE_JOBMATCHING_OPEN=true
// En prod, la valeur vient de scripts/deployment/production-features.json
// (une valeur de .env.production.local reste prioritaire).
export function isJobmatchingOpen(env = import.meta.env) {
  return String(env?.VITE_JOBMATCHING_OPEN ?? '').trim().toLowerCase() === 'true'
}

// Accès aux pages et données du jobmatching : tout le monde s'il est ouvert, l'administration sinon.
export function canAccessJobmatching(profile, env = import.meta.env) {
  return isJobmatchingOpen(env) || hasAdminNavigationAccess(profile)
}
