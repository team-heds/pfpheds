import { ref } from 'vue'

const THEME_KEY = 'jobmatching-theme'

// Thème choisi par la personne, sinon celui de son système.
function initialDark() {
  if (typeof window === 'undefined') return false
  try {
    const stored = window.localStorage.getItem(THEME_KEY)
    if (stored === 'dark' || stored === 'light') return stored === 'dark'
  } catch {
    // stockage indisponible (navigation privée stricte) : on suit le système
  }
  return Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches)
}

// Partagé entre les pages jobmatching : le choix suit la personne d'une page à l'autre.
const isDark = ref(initialDark())

export function useJobmatchingTheme() {
  function toggleTheme() {
    isDark.value = !isDark.value
    try {
      window.localStorage.setItem(THEME_KEY, isDark.value ? 'dark' : 'light')
    } catch {
      // le choix ne sera simplement pas mémorisé
    }
  }
  return { isDark, toggleTheme }
}
