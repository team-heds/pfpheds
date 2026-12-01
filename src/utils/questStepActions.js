import { gamificationFeatures } from '@/config/gamificationFeatures'

/**
 * Actions qui valident une étape de quête, vérifiées par le serveur
 * (migration 20261201110000_gamification_quest_game_steps). Les jeux ont une page à ouvrir.
 */
export const QUEST_STEP_ACTIONS = Object.freeze([
  { value: 'LOGIN', label: 'Connexion' },
  { value: 'PROFILE_UPDATE', label: 'Mise à jour du profil' },
  { value: 'POST', label: 'Publication' },
  { value: 'WORD_OF_WEEK', label: 'Mot de la semaine trouvé', to: '/mot-de-la-semaine', feature: 'wordOfDay' },
  { value: 'QUIZ_COMPLETE', label: 'Quiz terminé', to: '/quiz', feature: 'quizzes' },
  { value: 'QUIZ_DUEL', label: 'Duel de quiz joué', to: '/duels', feature: 'quizDuel' },
])

/** Page du jeu à ouvrir pour valider l'étape, ou null (pas un jeu, ou jeu fermé). */
export function questStepGameLink(actionType, features = gamificationFeatures) {
  const action = QUEST_STEP_ACTIONS.find((item) => item.value === actionType)
  return action?.to && features[action.feature] ? action.to : null
}
