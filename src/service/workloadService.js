import { supabase } from '@/supabase'
import {
  createTeacherIdentityResolver,
  normalizeTeacherIdentityKey,
  stripTeacherAccents
} from '@/domain/si/teacherIdentity'

/**
 * Service de calcul de feuille de charges pour les enseignants SI
 * 
 * Pilier 1.1 — Enseignement de base
 * (préparation, présence, correction d'examens)
 * 
 * Coefficients selon le nombre d'enseignants par créneau :
 *   1 prof   → 4.0
 *   2 profs  → 2.5
 *   3+ profs → 2.2
 * 
 * Ateliers (pratique) : coefficient fixe 1.6
 */

// ── Coefficients Pilier 1.1 ────────────────────────────
export const PILIER_1_1_COEFFICIENTS = [
  { teacherCount: 1, coeff: 4.0, label: '1 enseignant' },
  { teacherCount: 2, coeff: 2.5, label: '2 enseignants' },
  { teacherCount: 3, coeff: 2.2, label: '3+ enseignants' }
]

export const ATELIER_COEFFICIENT = 1.6

// Types d'activité reconnus comme "atelier"
export const ATELIER_ACTIVITIES = ['Atelier', 'atelier', 'Pratique', 'pratique', 'Labo', 'labo']

// Entrées à ignorer (pas des vrais enseignants)
const EXCLUDED_TEACHERS = [
  '?', 'a réattribuer', 'a repourvoir', 'vacataire', 'postulation',
  'pas d\'enseignant', 'mentorat', 'médiation santé', 'nouveau rm',
  'infirmière.àdéfinir', 'physio.àdéfinir', 'intervenant externe ?',
  'sipe', 'arfec', 'queer valais', 'sofia'
]

const EXCLUDED_TEACHER_KEYWORDS = [
  'postulation',
  'repourvoir',
  'reattribuer',
  'réattribuer',
  'pas d\'enseignant',
  'a reattribuer',
  'a réattribuer'
]

// ── Helpers ─────────────────────────────────────────────

/**
 * Supprime les accents d'une chaîne (é→e, è→e, ê→e, etc.)
 */
function stripAccents(str) {
  return stripTeacherAccents(str)
}

/**
 * Génère une clé de regroupement insensible aux accents, tirets, casse, points
 * Applique les alias manuels pour fusionner les variantes impossibles à résoudre
 */
export function teacherKey(raw) {
  return normalizeTeacherIdentityKey(raw)
}

export function normalizeTeacherName(raw) {
  if (!raw) return null

  let source = raw
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (parsed && typeof parsed === 'object') {
          source = parsed.display_name || parsed.name || `${parsed.forname || ''} ${parsed.family_name || ''}`.trim() || parsed.email || ''
        }
      } catch {
        source = raw
      }
    }
  }

  if (typeof raw === 'object') {
    source = raw.display_name || raw.name || `${raw.forname || ''} ${raw.family_name || ''}`.trim() || raw.email || ''
  }

  if (typeof source !== 'string') return null

  let name = source.replace(/"/g, '').trim()
  if (!name) return null

  const lowered = name.toLowerCase()
  const loweredNoAccent = stripAccents(lowered)

  // Ignorer les entrées non-personnes
  if (EXCLUDED_TEACHERS.some(e => lowered === e)) return null
  if (EXCLUDED_TEACHER_KEYWORDS.some(k => lowered.includes(k) || loweredNoAccent.includes(stripAccents(k)))) return null
  // Ignorer les entrées descriptives (contient "enseignant", "intervenants", "physios", etc.)
  if (/^\d+ (enseignant|intervenant|physio)/i.test(name)) return null
  // Ignorer les entrées qui commencent par des descriptions longues
  if (/^(Diététicienne|Infirmière en)/i.test(name)) return null

  // Remplacer les points par des espaces (prenom.nom → prenom nom)
  name = name.replace(/\./g, ' ')
  // Normaliser les espaces multiples
  name = name.replace(/\s+/g, ' ').trim()

  // Title Case : chaque mot commence par une majuscule
  name = name.split(' ').map(word => {
    if (!word) return ''
    // Garder les particules en minuscule (de, da, al, du, le, la)
    if (['de', 'da', 'du', 'le', 'la', 'al', 'des', 'von'].includes(word.toLowerCase()) && word.length <= 3) {
      return word.toLowerCase()
    }
    // Gérer les tirets composés (epiney-perruchoud → Epiney-Perruchoud)
    if (word.includes('-')) {
      return word.split('-').map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join('-')
    }
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
  }).join(' ')

  return name
}

/**
 * Retourne le coefficient Pilier 1.1 selon le nombre de profs sur le créneau
 * @param {number} teacherCount - Nombre d'enseignants assignés au créneau
 * @param {boolean} isAtelier - true si activité de type atelier/pratique
 */
export function getCoefficient(teacherCount, isAtelier = false) {
  if (isAtelier) return ATELIER_COEFFICIENT
  if (teacherCount <= 1) return 4.0
  if (teacherCount === 2) return 2.5
  return 2.2 // 3+
}

/**
 * Retourne un label explicatif du coefficient
 */
export function getCoefficientLabel(teacherCount, isAtelier = false) {
  if (isAtelier) return 'Atelier → ×1.6'
  if (teacherCount <= 1) return '1 prof → ×4.0'
  if (teacherCount === 2) return '2 profs → ×2.5'
  return `${teacherCount} profs → ×2.2`
}

/**
 * Détermine si une activité est un atelier
 */
export function isAtelierActivity(activity) {
  if (!activity) return false
  const normalized = String(activity).toLowerCase().trim()
  return normalized === 'atelier' || normalized === 'atelier / pratique' || normalized === 'pratique' || normalized === 'labo'
}

function isAtelierTextFallback(text) {
  if (!text) return false
  const normalized = stripAccents(String(text).toLowerCase())
  return /\batelier\b/.test(normalized) || /\blabo\b/.test(normalized)
}

function classifyAtelierSlot(slot) {
  if (slot?.activity_type) {
    return {
      isAtelier: isAtelierActivity(slot.activity_type),
      source: 'activity_type'
    }
  }

  // Legacy fallback: l'activité libre peut contenir un préfixe de type "Atelier — ..."
  if (slot?.activity) {
    const activityHead = String(slot.activity).split('—')[0].trim()
    if (isAtelierActivity(activityHead)) return { isAtelier: true, source: 'activity' }
    if (isAtelierTextFallback(slot.activity)) return { isAtelier: true, source: 'activity' }
  }

  // Dernier recours pour anciens slots non structurés
  if (isAtelierTextFallback(slot?.course_title)) {
    return { isAtelier: true, source: 'course_title' }
  }

  return { isAtelier: false, source: 'none' }
}

/**
 * Normalise un code classe : tout en majuscules, trim
 * "bac26" → "BAC26", "BAC25-pa" → "BAC25-PA", "Bac25-TP" → "BAC25-TP"
 */
function normalizeClassCode(code) {
  if (!code) return 'non-assigné'
  return code.trim().toUpperCase()
}

function toPlanningClassCode(code) {
  if (!code) return null
  const raw = String(code).trim().toUpperCase()
  if (!raw) return null
  return /^B\d/.test(raw) ? `BAC${raw.slice(1)}` : raw
}

function buildAcademicYearClassCodeSet(classes) {
  const set = new Set()
  for (const cls of (classes || [])) {
    const raw = cls?.code
    if (!raw) continue
    const normalizedRaw = normalizeClassCode(raw)
    const planningCode = toPlanningClassCode(raw)

    if (normalizedRaw) set.add(normalizedRaw)
    if (planningCode) set.add(planningCode)
  }
  return set
}

/**
 * Parse un horaire en { h, m } en gérant tous les formats :
 *  "08:30", "08.30", "08h30", "8.30", "0830", "1530", "8:30"
 */
function parseTime(t) {
  if (!t) return null
  t = t.trim()
  // Formats HH:MM, HH.MM et HHhMM (avec secondes optionnelles pour HH:MM).
  const separated = t.match(/^(\d{1,2})\s*[:.h]\s*(\d{2})(?::\d{2})?$/i)
  if (separated) {
    const h = Number(separated[1])
    const m = Number(separated[2])
    if (h <= 23 && m <= 59) return { h, m }
  }
  // Format HHMM (ex: "1530") ou HMM (ex: "930")
  if (/^\d{3,4}$/.test(t)) {
    const n = parseInt(t, 10)
    const h = Math.floor(n / 100)
    const m = n % 100
    if (h <= 23 && m <= 59) return { h, m }
  }
  return null
}

/**
 * Calcule la durée en heures entre start_time et end_time
 * Gère les formats : "HH:MM", "HH.MM", "HHhMM", "HHMM"
 */
export function computeHours(startTime, endTime) {
  const s = parseTime(startTime)
  const e = parseTime(endTime)
  if (!s || !e) return 0
  const hours = (e.h + e.m / 60) - (s.h + s.m / 60)
  return hours > 0 ? hours : 0
}

/**
 * Arrondit une valeur au 0.5 le plus proche
 */
function roundHalf(val) {
  return Math.round(val * 2) / 2
}

/**
 * Calcule le nombre de périodes entre start_time et end_time
 * - Journée complète (start < 12h et end > 12h) = 6 périodes
 * - Demi-journée = durée/45min arrondi au 0.5, plafonné à 3
 */
export function computePeriods(startTime, endTime) {
  const s = parseTime(startTime)
  const e = parseTime(endTime)
  if (!s || !e) return 0
  const startMin = s.h * 60 + s.m
  const endMin = e.h * 60 + e.m
  if (endMin <= startMin) return 0

  // Journée complète : commence le matin, finit l'après-midi
  if (s.h < 12 && e.h >= 13) return 6

  // Demi-journée : nombre entier de blocs de 45min, min 1, max 3
  const periods = Math.floor((endMin - startMin) / 45)
  return Math.min(Math.max(periods, 1), 3)
}

export function calculateAssignmentPreview(slot, selectedTeacherIds, currentTeacherWorkloads) {
  if (!selectedTeacherIds || selectedTeacherIds.length === 0) {
    return []
  }

  const periods = computePeriods(slot.startTime, slot.endTime)
  if (periods === 0) {
    return []
  }

  const isAtelier = isAtelierActivity(slot.activity_type)
  const coefficient = getCoefficient(selectedTeacherIds.length, isAtelier)
  const addedPeriods = periods * coefficient

  return selectedTeacherIds.map(teacherId => {
    const workload = currentTeacherWorkloads.get(teacherId)
    const currentWeighted = workload?.currentWeighted ?? 0
    const teacherName = workload?.name ?? 'Unknown Teacher'
    const newWeighted = currentWeighted + addedPeriods
    const isOverloaded = newWeighted > 100

    return {
      teacherId,
      teacherName,
      currentWeighted,
      addedPeriods,
      newWeighted,
      isOverloaded
    }
  })
}

// ── Service principal ───────────────────────────────────

class WorkloadService {

  /**
   * Récupère tous les enseignants SI
   */
  async getTeachers() {
    const { data, error } = await supabase
      .from('user_profiles')
      .select('user_id, display_name, forname, family_name, email')
      .eq('role', 'EnseignantSoins')
      .order('display_name')

    if (error) throw error
    return (data || []).map(t => ({
      id: t.user_id,
      name: t.display_name || `${t.forname || ''} ${t.family_name || ''}`.trim(),
      email: t.email
    }))
  }

  /**
   * Récupère les classes avec leur nombre d'étudiants
   */
  async getClassesWithStudentCount(academicYearId) {
    let query = supabase
      .from('classes')
      .select('*')
      .order('code')

    if (academicYearId) {
      query = query.eq('academic_year_id', academicYearId)
    }

    const { data, error } = await query
    if (error) throw error
    return data || []
  }

  /**
   * Met à jour le nombre d'étudiants d'une classe
   */
  async updateStudentCount(classId, studentCount) {
    const { data, error } = await supabase
      .from('classes')
      .update({ student_count: studentCount })
      .eq('id', classId)
      .select()
      .single()

    if (error) throw error
    return data
  }

  /**
   * Récupère tous les créneaux d'un semestre pour toutes les classes
   */
  async getAllTimeSlots(semester) {
    let query = supabase
      .from('planning_time_slots')
      .select('*')
      .order('week_number')
      .order('day_index')
      .order('start_time')

    if (semester === 'spring') {
      query = query.gte('week_number', 8).lte('week_number', 37)
    } else if (semester === 'autumn') {
      query = query.or('week_number.gte.38,week_number.lte.7')
    }

    const { data, error } = await query
    if (error) throw error
    return data || []
  }

  /**
   * Récupère uniquement les créneaux de l'enseignant identifié par auth.uid().
   * Le périmètre est imposé par la fonction PostgreSQL, sans identifiant cible.
   */
  async getMyWorkloadSlots() {
    const { data, error } = await supabase.rpc('get_my_si_workload_slots')
    if (error) throw error
    return data || []
  }

  async getMyTeacherProfile() {
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError) throw authError
    if (!user?.id) return null

    const { data, error } = await supabase
      .from('user_profiles')
      .select('user_id, display_name, forname, family_name, email')
      .eq('user_id', user.id)
      .maybeSingle()
    if (error) throw error
    return data ? {
      id: data.user_id,
      name: data.display_name || `${data.forname || ''} ${data.family_name || ''}`.trim(),
      email: data.email
    } : null
  }

  /**
   * Charge les corrections de noms validées (planning_teacher_corrections).
   * Ignore les erreurs RLS pour les non-admins.
   */
  async getTeacherCorrections() {
    try {
      const { data, error } = await supabase
        .from('planning_teacher_corrections')
        .select('raw_variant, user_id, confidence')
        .not('validated_at', 'is', null)
      if (error) throw error
      return (data || []).map(row => ({
        rawVariant: row.raw_variant,
        userId: row.user_id,
        confidence: row.confidence
      }))
    } catch (error) {
      console.warn('⚠️ [workloadService] Cannot load teacher corrections (RLS restriction):', error.message)
      return []
    }
  }

  /**
   * Calcule la feuille de charges complète pour tous les enseignants
   * 
   * @param {string} semester - 'autumn', 'spring', ou 'all'
   * @param {string} academicYearId - ID de l'année académique
   * @returns {Object} { teachers: [...], summary: {...} }
   */
  async getModuleNames() {
    const { data, error } = await supabase
      .from('modules')
      .select('code, title')

    if (error) throw error
    const map = {}
    for (const m of (data || [])) {
      if (m.code && m.title) map[m.code.trim()] = m.title
    }
    return map
  }

  async computeWorkload(semester, academicYearId, { planningSlots = null, personal = false, debug = false, targetTeacherId = null } = {}) {
    // En mode personnel, l'identifiant sert uniquement à choisir le profil canonique
    // attendu; la liste des créneaux vient du RPC scoped à auth.uid().
    const personalWorkload = Boolean(personal)
    const [teachers, classes, moduleNames, corrections] = await Promise.all([
      personalWorkload ? this.getMyTeacherProfile().then(teacher => teacher ? [teacher] : []) : this.getTeachers(),
      this.getClassesWithStudentCount(academicYearId),
      this.getModuleNames(),
      this.getTeacherCorrections()
    ])
    const workloadTeachers = teachers

    const identityResolver = createTeacherIdentityResolver(workloadTeachers, { corrections })

    // 2. Filtrer les créneaux sur les classes de l'année académique active
    // (sinon on mélange plusieurs cohortes/années et les heures deviennent fausses)
    const classCodeSet = buildAcademicYearClassCodeSet(classes)
    const planningSource = Array.isArray(planningSlots)
      ? 'provided'
      : personalWorkload
        ? 'personal_rpc'
        : 'all_slots'
    let allSlotsRaw = Array.isArray(planningSlots)
      ? planningSlots
      : personalWorkload
        ? await this.getMyWorkloadSlots()
        : await this._getAllSlots()
    const sourceSlotCount = allSlotsRaw?.length || 0
    const personalIdentityDiagnostics = {
      slotsWithMatchingTeacherIdentity: 0,
      resolvedById: 0,
      resolvedByEmail: 0,
      resolvedByName: 0,
      unresolved: 0,
      ambiguous: 0,
      excluded: 0,
      rawTeacherFieldNotArray: 0,
      samples: []
    }

    if (personalWorkload || debug) {
      const diagnosticTeacher = personalWorkload ? teachers[0] : teachers.find(teacher => String(teacher.id) === String(targetTeacherId))
      const diagnosticResolver = personalWorkload ? identityResolver : createTeacherIdentityResolver(diagnosticTeacher ? [diagnosticTeacher] : [], { corrections })
      allSlotsRaw = (allSlotsRaw || []).filter(slot => {
        if (!Array.isArray(slot.teachers)) personalIdentityDiagnostics.rawTeacherFieldNotArray++
        const resolutions = (Array.isArray(slot.teachers) ? slot.teachers : [])
          .map(rawTeacher => ({ rawTeacher, resolution: diagnosticResolver.resolve(rawTeacher) }))
        const matchingResolutions = diagnosticTeacher
          ? resolutions.filter(({ resolution }) =>
            resolution.status === 'resolved'
            && String(resolution.teacher?.id || '') === String(diagnosticTeacher.id || '')
          )
          : []
        resolutions.forEach(({ resolution }) => {
          if (resolution.status === 'resolved' && resolution.source === 'id') personalIdentityDiagnostics.resolvedById++
          else if (resolution.status === 'resolved' && resolution.source === 'email') personalIdentityDiagnostics.resolvedByEmail++
          else if (resolution.status === 'resolved' && resolution.source === 'name') personalIdentityDiagnostics.resolvedByName++
          else if (resolution.status === 'unresolved') personalIdentityDiagnostics.unresolved++
          else if (resolution.status === 'ambiguous') personalIdentityDiagnostics.ambiguous++
          else if (resolution.status === 'excluded') personalIdentityDiagnostics.excluded++
        })
        if (matchingResolutions.length) {
          personalIdentityDiagnostics.slotsWithMatchingTeacherIdentity++
        }
        if (debug && personalIdentityDiagnostics.samples.length < 12 && (
          matchingResolutions.length || personalIdentityDiagnostics.samples.length < 5
        )) {
          personalIdentityDiagnostics.samples.push({
            slot: {
              id: slot.id,
              week: slot.week_number,
              classCode: slot.class_code,
              moduleCode: slot.module_code,
              courseTitle: slot.course_title,
              startTime: slot.start_time,
              endTime: slot.end_time
            },
            rawTeachers: Array.isArray(slot.teachers) ? slot.teachers : slot.teachers,
            resolutions: resolutions.map(({ resolution }) => ({
              status: resolution.status,
              source: resolution.source,
              resolvedTeacherId: resolution.teacher?.id || null,
              displayName: resolution.displayName,
              candidateIds: resolution.candidates?.map(candidate => candidate.id) || []
            }))
          })
        }
        return personalWorkload ? matchingResolutions.length > 0 : true
      })
    }

    if (semester === 'spring') {
      allSlotsRaw = allSlotsRaw.filter(slot => Number(slot.week_number) >= 8 && Number(slot.week_number) <= 37)
    } else if (semester === 'autumn') {
      allSlotsRaw = allSlotsRaw.filter(slot => Number(slot.week_number) >= 38 || Number(slot.week_number) <= 7)
    }
    const identityMatchedSlotCount = allSlotsRaw?.length || 0
    const allSlots = academicYearId
      ? (allSlotsRaw || []).filter(slot => classCodeSet.has(normalizeClassCode(slot.class_code)))
      : (allSlotsRaw || [])

    if (debug) {
      console.groupCollapsed('[SI teacher debug] Source des périodes')
      console.log({
        mode: personalWorkload ? 'profil connecté (RPC personnel)' : planningSource,
        profile: (personalWorkload ? teachers[0] : teachers.find(teacher => String(teacher.id) === String(targetTeacherId))) ? {
          id: (personalWorkload ? teachers[0] : teachers.find(teacher => String(teacher.id) === String(targetTeacherId))).id,
          name: (personalWorkload ? teachers[0] : teachers.find(teacher => String(teacher.id) === String(targetTeacherId))).name,
          email: (personalWorkload ? teachers[0] : teachers.find(teacher => String(teacher.id) === String(targetTeacherId))).email
        } : null,
        academicYearId,
        academicYearClassCount: classes.length,
        academicYearClassCodes: [...classCodeSet],
        sourceSlotCount,
        slotsAfterIdentityMatch: identityMatchedSlotCount,
        slotsAfterAcademicYearClassFilter: allSlots.length,
        identityDiagnostics: personalIdentityDiagnostics
      })
      console.groupEnd()
    }

    // 3. Construire la feuille de charges par enseignant (groupé par teacherKey)
    // keyMap: teacherKey → { teacher, workload }
    // On garde le "meilleur" nom d'affichage (le plus long / avec accents)
    const teacherWorkloads = {}  // teacherKey → workload
    const keyDisplayName = {}    // teacherKey → meilleur nom d'affichage
    const diagnostics = {
      scannedSlots: allSlots.length,
      slotsWithoutTeachers: 0,
      slotsWithNoValidTeacher: 0,
      slotsWithInvalidTime: 0,
      slotsWithExcludedTeacherEntries: 0,
      resolvedTeacherEntries: 0,
      resolvedById: 0,
      resolvedByEmail: 0,
      resolvedByName: 0,
      unresolvedTeacherEntries: 0,
      ambiguousTeacherEntries: 0,
      excludedTeacherEntries: 0,
      unresolvedTeachers: [],
      ambiguousTeachers: [],
      atelierDetectedByActivityType: 0,
      atelierDetectedByFallback: 0,
      coefficientDistribution: {
        '1.6': 0,
        '2.2': 0,
        '2.5': 0,
        '4.0': 0
      },
      rows: []
    }

    function pickBestName(key, candidate) {
      const current = keyDisplayName[key]
      if (!current) { keyDisplayName[key] = candidate; return }
      // Préférer le nom le plus long (plus complet), avec accents
      if (candidate.length > current.length) keyDisplayName[key] = candidate
    }

    const unresolvedTeacherNames = new Set()
    const ambiguousTeacherNames = new Set()

    // Initialiser chaque prof depuis user_profiles avec une clé stable Supabase.
    for (const teacher of identityResolver.teachers) {
      const normName = normalizeTeacherName(teacher.name) || teacher.name
      const key = `user:${teacher.id}`
      teacher.name = normName
      pickBestName(key, normName)
      if (!teacherWorkloads[key]) {
        teacherWorkloads[key] = {
          teacher,
          slots: [],
          totalPresencePeriods: 0,
          totalWeightedPeriods: 0,
          byModule: {},
          byClass: {},
          byActivity: { cours: { periods: 0, weighted: 0 }, atelier: { periods: 0, weighted: 0 } },
          _seenSlots: new Set()
        }
      }
    }

    // 4. Parcourir chaque créneau et attribuer aux profs
    for (const slot of allSlots) {
      const rawTeachers = Array.isArray(slot.teachers) ? slot.teachers : []
      if (rawTeachers.length === 0) {
        diagnostics.slotsWithoutTeachers++
        diagnostics.rows.push({
          slotId: slot.id,
          weekNumber: slot.week_number,
          day: slot.day,
          classCode: normalizeClassCode(slot.class_code),
          moduleCode: slot.module_code || '',
          courseTitle: slot.course_title || '',
          activityType: slot.activity_type || '',
          activity: slot.activity || '',
          rawTeacherCount: 0,
          normalizedTeacherCount: 0,
          rawTeachers: '',
          normalizedTeachers: '',
          periods: 0,
          isAtelier: false,
          atelierSource: 'none',
          coefficient: '',
          coeffLabel: '',
          weightedPeriods: 0,
          issue: 'no_teachers'
        })
        continue
      }

      const periods = computePeriods(slot.start_time, slot.end_time)
      if (periods <= 0) {
        diagnostics.slotsWithInvalidTime++
        diagnostics.rows.push({
          slotId: slot.id,
          weekNumber: slot.week_number,
          day: slot.day,
          classCode: normalizeClassCode(slot.class_code),
          moduleCode: slot.module_code || '',
          courseTitle: slot.course_title || '',
          activityType: slot.activity_type || '',
          activity: slot.activity || '',
          rawTeacherCount: rawTeachers.length,
          normalizedTeacherCount: 0,
          rawTeachers: rawTeachers.map(t => (typeof t === 'object' ? t?.name : t)).filter(Boolean).join(' | '),
          normalizedTeachers: '',
          periods: 0,
          isAtelier: false,
          atelierSource: 'none',
          coefficient: '',
          coeffLabel: '',
          weightedPeriods: 0,
          issue: 'invalid_time'
        })
        continue
      }

      // Détecter atelier avec priorité au champ structuré activity_type
      const atelierDetection = classifyAtelierSlot(slot)
      const isAtelier = atelierDetection.isAtelier
      if (isAtelier) {
        if (atelierDetection.source === 'activity_type') {
          diagnostics.atelierDetectedByActivityType++
        } else {
          diagnostics.atelierDetectedByFallback++
        }
      }
      // Résoudre puis dédupliquer chaque identité vers le profil Supabase canonique.
      const seen = new Set()
      const slotTeacherKeys = []
      const normalizedTeacherNames = []
      const slotTeacherResolutions = new Map()
      const identityIssues = []
      for (const raw of rawTeachers) {
        const resolution = identityResolver.resolve(raw)
        if (resolution.status === 'excluded') {
          diagnostics.excludedTeacherEntries++
          continue
        }

        if (resolution.status === 'resolved') {
          diagnostics.resolvedTeacherEntries++
          if (resolution.source === 'id') diagnostics.resolvedById++
          if (resolution.source === 'email') diagnostics.resolvedByEmail++
          if (resolution.source === 'name') diagnostics.resolvedByName++
        } else if (resolution.status === 'ambiguous') {
          diagnostics.ambiguousTeacherEntries++
          ambiguousTeacherNames.add(resolution.displayName)
          identityIssues.push(`ambigu: ${resolution.displayName}`)
        } else {
          diagnostics.unresolvedTeacherEntries++
          unresolvedTeacherNames.add(resolution.displayName)
          identityIssues.push(`non résolu: ${resolution.displayName}`)
        }

        const key = resolution.key
        if (!key || seen.has(key)) continue
        const norm = normalizeTeacherName(resolution.displayName) || resolution.displayName
        seen.add(key)
        slotTeacherKeys.push(key)
        normalizedTeacherNames.push(norm)
        slotTeacherResolutions.set(key, resolution)
        pickBestName(key, norm)
      }
      const teacherCount = slotTeacherKeys.length
      if (teacherCount === 0) {
        diagnostics.slotsWithNoValidTeacher++
        diagnostics.rows.push({
          slotId: slot.id,
          weekNumber: slot.week_number,
          day: slot.day,
          classCode: normalizeClassCode(slot.class_code),
          moduleCode: slot.module_code || '',
          courseTitle: slot.course_title || '',
          activityType: slot.activity_type || '',
          activity: slot.activity || '',
          rawTeacherCount: rawTeachers.length,
          normalizedTeacherCount: 0,
          rawTeachers: rawTeachers.map(t => (typeof t === 'object' ? t?.name : t)).filter(Boolean).join(' | '),
          normalizedTeachers: '',
          periods,
          isAtelier,
          atelierSource: atelierDetection.source,
          coefficient: '',
          coeffLabel: '',
          weightedPeriods: 0,
          identityIssues: identityIssues.join(' | '),
          issue: 'no_valid_teacher'
        })
        continue
      }

      if (teacherCount < rawTeachers.length) {
        diagnostics.slotsWithExcludedTeacherEntries++
      }

      const coeff = getCoefficient(teacherCount, isAtelier)
      const coeffLabel = getCoefficientLabel(teacherCount, isAtelier)
      const weightedPeriods = Math.round(periods * coeff * 10) / 10
      const coeffKey = coeff.toFixed(1)
      if (diagnostics.coefficientDistribution[coeffKey] !== undefined) {
        diagnostics.coefficientDistribution[coeffKey]++
      }

      diagnostics.rows.push({
        slotId: slot.id,
        weekNumber: slot.week_number,
        day: slot.day,
        classCode: normalizeClassCode(slot.class_code),
        moduleCode: slot.module_code || '',
        courseTitle: slot.course_title || '',
        activityType: slot.activity_type || '',
        activity: slot.activity || '',
        rawTeacherCount: rawTeachers.length,
        normalizedTeacherCount: teacherCount,
        rawTeachers: rawTeachers.map(t => (typeof t === 'object' ? t?.name : t)).filter(Boolean).join(' | '),
        normalizedTeachers: normalizedTeacherNames.join(' | '),
        periods,
        isAtelier,
        atelierSource: atelierDetection.source,
        coefficient: coeff,
        coeffLabel,
        weightedPeriods,
        identityIssues: identityIssues.join(' | '),
        issue: identityIssues.length > 0
          ? 'teacher_identity_issue'
          : teacherCount < rawTeachers.length ? 'excluded_teacher_entries' : ''
      })

      for (const key of slotTeacherKeys) {
        const identity = slotTeacherResolutions.get(key)

        // Si le prof n'est pas dans la liste user_profiles, l'ajouter dynamiquement
        if (!teacherWorkloads[key]) {
          teacherWorkloads[key] = {
            teacher: identity?.teacher || {
              id: null,
              name: keyDisplayName[key] || identity?.displayName || key,
              email: null,
              identityStatus: identity?.status || 'unresolved'
            },
            slots: [],
            totalPresencePeriods: 0,
            totalWeightedPeriods: 0,
            byModule: {},
            byClass: {},
            byActivity: { cours: { periods: 0, weighted: 0 }, atelier: { periods: 0, weighted: 0 } },
            _seenSlots: new Set()  // pour dédoublonner TP/PA
          }
        }

        const workload = teacherWorkloads[key]
        // Mettre à jour le nom d'affichage avec le meilleur trouvé
        workload.teacher.name = keyDisplayName[key] || workload.teacher.name

        // Dédoublonner : même semaine + jour + horaire = même créneau physique
        // (BAC25 et BAC25-PA/TP au même moment = un seul créneau réel)
        const slotFingerprint = `${slot.week_number}|${slot.day}|${slot.start_time}|${slot.end_time}`
        if (workload._seenSlots.has(slotFingerprint)) {
          // Créneau déjà compté pour ce prof, on ajoute juste la classe
          const existingSlot = workload.slots.find(s => 
            s.weekNumber === slot.week_number && s.day === slot.day &&
            s.startTime === slot.start_time && s.endTime === slot.end_time
          )
          if (existingSlot) {
            const normClass = normalizeClassCode(slot.class_code)
            if (normClass && !existingSlot.classCode.includes(normClass)) {
              existingSlot.classCode += ', ' + normClass
            }
          }
          continue
        }
        workload._seenSlots.add(slotFingerprint)

        // Détail du créneau
        workload.slots.push({
          id: slot.id,
          weekNumber: slot.week_number,
          day: slot.day,
          date: slot.date,
          startTime: slot.start_time,
          endTime: slot.end_time,
          classCode: normalizeClassCode(slot.class_code),
          moduleCode: slot.module_code,
          moduleName: moduleNames[slot.module_code] || slot.module_code || '',
          courseTitle: slot.course_title,
          activity: isAtelier ? 'Atelier' : (slot.activity || 'Cours'),
          room: slot.room,
          periods,
          teacherCount,
          isAtelier,
          coefficient: coeff,
          coeffLabel,
          weightedPeriods
        })

        // Totaux
        workload.totalPresencePeriods += periods
        workload.totalWeightedPeriods += weightedPeriods

        // Par module
        const moduleKey = slot.module_code || 'non-assigné'
        if (!workload.byModule[moduleKey]) {
          workload.byModule[moduleKey] = { periods: 0, weighted: 0, title: moduleNames[moduleKey] || moduleKey }
        }
        workload.byModule[moduleKey].periods += periods
        workload.byModule[moduleKey].weighted += weightedPeriods

        // Par classe
        const classKey = normalizeClassCode(slot.class_code)
        if (!workload.byClass[classKey]) {
          workload.byClass[classKey] = { periods: 0, weighted: 0 }
        }
        workload.byClass[classKey].periods += periods
        workload.byClass[classKey].weighted += weightedPeriods

        // Par type (cours vs atelier)
        const typeKey = isAtelier ? 'atelier' : 'cours'
        workload.byActivity[typeKey].periods += periods
        workload.byActivity[typeKey].weighted += weightedPeriods
      }
    }

    // 5. Arrondir les totaux, calculer détail coefficients, et trier
    const result = Object.values(teacherWorkloads)
      .filter(w => w.slots.length > 0)
      .map(w => {
        // Calculer la répartition par coefficient
        const coeffBreakdown = {}
        for (const s of w.slots) {
          const label = s.coeffLabel
          if (!coeffBreakdown[label]) {
            coeffBreakdown[label] = { label, coeff: s.coefficient, slots: 0, periods: 0, weighted: 0 }
          }
          coeffBreakdown[label].slots++
          coeffBreakdown[label].periods += s.periods
          coeffBreakdown[label].weighted += s.weightedPeriods
        }
        const byCoefficient = Object.values(coeffBreakdown)
          .map(c => ({
            ...c,
            periods: roundHalf(c.periods),
            weighted: Math.round(c.weighted * 10) / 10
          }))
          .sort((a, b) => b.weighted - a.weighted)

        return {
          teacher: w.teacher,
          slots: w.slots,
          totalPresencePeriods: roundHalf(w.totalPresencePeriods),
          totalWeightedPeriods: Math.round(w.totalWeightedPeriods * 10) / 10,
          byModule: Object.entries(w.byModule).map(([code, data]) => ({
            code,
            title: data.title,
            periods: roundHalf(data.periods),
            weighted: Math.round(data.weighted * 10) / 10
          })),
          byClass: Object.entries(w.byClass).map(([code, data]) => ({
            code,
            periods: roundHalf(data.periods),
            weighted: Math.round(data.weighted * 10) / 10
          })),
          byActivity: w.byActivity,
          byCoefficient
        }
      })
      .sort((a, b) => b.totalWeightedPeriods - a.totalWeightedPeriods)

    // 6. Résumé global
    const summary = {
      totalTeachers: result.length,
      totalPresencePeriods: roundHalf(result.reduce((s, w) => s + w.totalPresencePeriods, 0)),
      totalWeightedPeriods: Math.round(result.reduce((s, w) => s + w.totalWeightedPeriods, 0) * 10) / 10,
      totalSlots: result.reduce((s, w) => s + w.slots.length, 0),
      classesUsed: [...new Set(allSlots.map(s => s.class_code).filter(Boolean))].length
    }

    diagnostics.unresolvedTeachers = [...unresolvedTeacherNames].filter(Boolean).sort((a, b) => a.localeCompare(b, 'fr'))
    diagnostics.ambiguousTeachers = [...ambiguousTeacherNames].filter(Boolean).sort((a, b) => a.localeCompare(b, 'fr'))

    if (debug) {
      const debugTargetTeacherId = personalWorkload ? teachers[0]?.id : targetTeacherId
      const debugTargetWorkload = result.find(row => String(row.teacher?.id || '') === String(debugTargetTeacherId || ''))
      console.groupCollapsed('[SI teacher debug] Résultat calcul périodes')
      console.log({
        summary: {
          teachersWithWorkload: result.length,
          totalPresencePeriods: summary.totalPresencePeriods,
          totalWeightedPeriods: summary.totalWeightedPeriods,
          totalSlots: summary.totalSlots
        },
        targetTeacher: debugTargetWorkload ? {
          teacher: debugTargetWorkload.teacher,
          totalPresencePeriods: debugTargetWorkload.totalPresencePeriods,
          totalWeightedPeriods: debugTargetWorkload.totalWeightedPeriods,
          slots: debugTargetWorkload.slots
        } : null,
        diagnostics: {
          scannedSlots: diagnostics.scannedSlots,
          slotsWithoutTeachers: diagnostics.slotsWithoutTeachers,
          slotsWithNoValidTeacher: diagnostics.slotsWithNoValidTeacher,
          slotsWithInvalidTime: diagnostics.slotsWithInvalidTime,
          resolvedTeacherEntries: diagnostics.resolvedTeacherEntries,
          resolvedById: diagnostics.resolvedById,
          resolvedByEmail: diagnostics.resolvedByEmail,
          resolvedByName: diagnostics.resolvedByName,
          unresolvedTeacherEntries: diagnostics.unresolvedTeacherEntries,
          ambiguousTeacherEntries: diagnostics.ambiguousTeacherEntries,
          excludedTeacherEntries: diagnostics.excludedTeacherEntries,
          unresolvedTeachers: diagnostics.unresolvedTeachers,
          ambiguousTeachers: diagnostics.ambiguousTeachers
        }
      })
      console.groupEnd()
    }

    return { teachers: result, summary, classes, diagnostics }
  }

  /**
   * Charge tous les créneaux (les deux semestres)
   */
  async _getAllSlots() {
    const rows = []
    for (let offset = 0; offset < 10000; offset += 1000) {
      const { data, error } = await supabase
        .from('planning_time_slots')
        .select('*')
        .order('id')
        .range(offset, offset + 999)

      if (error) throw error
      const page = data || []
      rows.push(...page)
      if (page.length < 1000) break
    }
    return rows
  }
}

const workloadService = new WorkloadService()
export default workloadService
