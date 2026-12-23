// Qui voit les entrées du jobmatching dans la plateforme (menu, profil).
// Les offres visent les étudiants physio ; l'administration y gère les offres.
// Tant que le jobmatching est fermé (VITE_JOBMATCHING_OPEN), personne ne voit ces entrées :
// l'administration y accède depuis /admin/jobmatching.

import { isJobmatchingOpen } from '@/config/jobmatchingAccess'
import {
  hasAdminNavigationAccess,
  isStudentProfile,
  normalizeAudienceToken,
  normalizePermissions,
} from '@/utils/userAudience'

export function isAcademicRestrictedProfile(profile) {
  return normalizePermissions(profile?.permissions).includes('academic.restricted')
}

// La filière vient de primary_track_id quand il est rempli, sinon du rôle (EtudiantSoins…).
export function isSoinsInfirmiersProfile(profile) {
  const track = String(profile?.primary_track_id || '').trim().toUpperCase()
  if (track) return track === 'SI'
  return normalizeAudienceToken(profile?.role).includes('soins')
}

export function canSeeJobmatching(profile) {
  if (!profile || isAcademicRestrictedProfile(profile)) return false
  if (!isJobmatchingOpen()) return false
  if (hasAdminNavigationAccess(profile)) return true
  return isStudentProfile(profile) && !isSoinsInfirmiersProfile(profile)
}
