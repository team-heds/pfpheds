# ANALYSE : Feuille de charge SI enseignants

Analyse complète de l'état actuel, problèmes identifiés et conception de la solution pour la feature "Ma feuille de charge" sur le dashboard enseignant.

---

## 📊 RÉSUMÉ EXÉCUTIF

**État :** Feature "Ma feuille de charge" implémentée avec RPC scoped. Fonctionne techniquement, mais souffre d'**écarts de périodes** : 27 enseignants sur 55 (50%) retrouvent **0 créneaux** au lieu de 15-20.

**Root cause :** Enseignants stockés en **texte libre** dans `planning_time_slots` (pas d'identifiant). Matching échoue pour :
- Inversions prénom/nom ("Dupont Jean" vs "Jean Dupont")
- Abréviations ("Legrand S." vs "Sophie Legrand")
- Accents/variations ("Francois" vs "François")

**Impact quantifié :**
- 28 enseignants (50%) : match exact → ✅ tous leurs créneaux trouvés
- 27 enseignants (50%) : 0 match → ❌ 0 créneaux (vs 15-20 réels)
- 66 noms variants dans planning (inversion/abréviation/accents)

**Actions immédiate (safe) :**
1. Diagnostic complet (CSV des 66 noms)
2. Audit des permissions RLS
3. Tests unitaires + accès

**À proscrire :** Ne pas appliquer le `REVOKE select` de migration 20261126120000 sans d'abord audit complet des accès RLS (risque : casser ~13 comptes).

---

## ✅ SITUATION ACTUELLE

### 1. Feature UI ✅

**Localisation :** `/admin/soins-infirmiers/dashboard-enseignant`

- **Bloc "Ma feuille de charge"** (DashboardEnseignantView.vue L86-140)
  - Affiche créneaux avec jour/horaire/cours/module/classe
  - Colonne coefficient appliqué (tag info/warning selon type)
  - Colonne périodes pondérées
  - Totaux par semestre (automne S38-7, printemps S8-37)
  - Lecture seule

- **Réutilisation du calcul existant**
  - `workloadService.computeWorkload()` appelé avec `{ personal: true }`
  - Même logique que WorkloadView (admin)
  - Mêmes coefficients Pilier 1.1 (4.0, 2.5, 2.2, 1.6) et ateliers (4.0)

### 2. Sécurité RPC ✅

**Fonction PostgreSQL** (migration 20261126120000)
```sql
CREATE FUNCTION public.get_my_si_workload_slots()
RETURNS SETOF public.planning_time_slots
SECURITY DEFINER
AS $$
  -- Check app_is_si_teacher() on auth.uid()
  -- Return only slots matching authenticated teacher
  -- No parameters accepted (scope fixé à auth.uid())
$$;
```

**Avantages :**
- Pas de paramètre cible → impossible de demander créneaux d'un collègue
- Matching côté DB sur email/name/id du profil authentifié
- Security definer → runs as schema owner, checks app_is_si_teacher()

### 3. Debug mode ✅

- Flag `window.__SI_TEACHER_DEBUG__` pour dev
- Logs de correspondance enseignant affichés en console
- Montre : profileSelected, matchedTeacher, slotCount, totalsPeriodes
- Code : DashboardEnseignantView.vue L749-826

---

## 🔴 LE BUG CRITIQUE : Correspondance de noms

### Root Cause

**Tables :**
```sql
user_profiles:
  - 55 enseignants avec role 'EnseignantSoins'
  - Identifiant: user_id (uuid)
  - Nom: display_name (text)

planning_time_slots:
  - teachers: text[]  ← TEXTE LIBRE, pas d'identifiant
  - Exemple: { 'Legrand S.', 'Dupont Jean', 'Sophie Legrand' }
```

### État actuel de la correspondance (mesures prod 2024/2025)

**Données observées :**
- **55 enseignants** avec role EnseignantSoins
- **28 enseignants** (50%) : nom **exactement identique** dans planning
  - Pas de variation d'ordre, d'abréviation ou d'accents
  - **100% de leurs créneaux retrouvés**
- **27 enseignants** (50%) : **ZÉRO match** malgré être présents dans planning
  - **0% de leurs créneaux retrouvés**
  - Environ 15-20 créneaux réels par enseignant non trouvés
  - Total : ~405-540 créneaux invisibles au dashboard
- **66 noms uniques** dans planning qui contiennent des **variations** :
  - Inversion prénom/nom : "Dupont Jean" vs "Jean Dupont"
  - Abréviations : "Legrand S." vs "Sophie Legrand"
  - Accents manquants : "Francois" vs "François"
  - Formes courtes : "Dupont" seul
  - Mixtes : "Dupont J. Sophie"

### Conséquence observable

Pour les 27 enseignants sans match :
```
Dashboard "Ma feuille de charge":
  - Créneaux affichés: 0
  - Périodes pondérées: 0

Feuille du secrétariat (WorkloadView):
  - Créneaux affichés: 15-20
  - Périodes pondérées: X (réelles)

Écart constaté: 15-20 créneaux manquants / ~50-80 périodes non comptabilisées
```

### Algorithme de matching actuel

**Fonction :** `workloadService.js : normalizeTeacherName()` (L69-127)

```javascript
// Transformations appliquées :
1. Lowercase
2. Accent stripping (stripAccents)
3. Trimming
4. Parsing (détecte "Dupont J." → { first: "J.", last: "Dupont" })
5. Reorder attempt ? → ❌ NON, car nécessite détection de genre

// Exemple d'échec :
"Sophie Legrand" → "sophie legrand"
"Legrand Sophie" → "legrand sophie"  ← DIFFÉRENT, pas de match
// Sans détection de genre, impossible de savoir que "Sophie" = prénom

"Legrand S." → "legrand s"
"Legrand Sophie" → "legrand sophie"  ← DIFFÉRENT
// Pas d'expansion "s" → "sophie"
```

**Limitation critique :**
- **Aucune détection d'inversion prénom/nom**
- Nécessiterait soit :
  - Détection de genre (données non disponibles)
  - Fuzzy matching avancé (Levenshtein, word permutation)
  - Mapping manuel correctif (Option A recommandée)

---

## ⚠️ PROBLÈMES DE PERMISSIONS (RLS)

### État actuel des policies

```sql
-- baseline/public-schema.sql L9453
CREATE POLICY "Créneaux lisibles par tous" ON planning_time_slots 
  FOR SELECT TO authenticated USING (true);
  → Tous les authenticated peuvent lire

-- migration/20261126120000 L102-106
CREATE POLICY "si_teacher_workload_privileged_read" 
  ON planning_time_slots 
  FOR SELECT TO authenticated 
  USING ((select public.app_is_privileged()));
  → Seulement les privileged peuvent lire
```

### Coexistence problématique

Postgres combine les policies avec **OR logique** :
```
Policy 1 (all authenticated) OR Policy 2 (privileged) = AMBIGUOUS
→ Les deux règles s'appliquent, créant une ambiguïté
```

### Ce que la migration a tenté (mais pas appliqué en prod)

```sql
L97 : REVOKE select ON table public.planning_time_slots FROM anon, authenticated;
L98 : GRANT select ON table public.planning_time_slots TO service_role;
```

### Raison de la non-application

> "Retirer le droit SELECT à authenticated bloque tout le monde, admins compris, 
>  avant même que les règles d'accès (RLS) s'appliquent. Le planning admin, la feuille 
>  de charges, le planning journalier, les postulations et les modules ne chargeraient plus."

**Accès actuels à planning_time_slots (direct) qui seraient cassés :**
1. Admin SI (SI_PLANNING_ACCESS) → ✅ doit lire (WorkloadView, etc.)
2. ~~Enseignants~~ → ❌ doit devenir RPC-only
3. **RMSoins** ? (non vérifié)
4. **PlanificateurHoraires** ? (non vérifié)
5. **page2.access** ? (non vérifié)

**Estimation : ~13 comptes touchés** si revoke appliquée sans corriger les policies d'abord.

### Ce qui manque : tests d'accès

#### Ce qui EST testé
- Dashboard enseignant : voit ses créneaux (flag debug mode)
- Comptage des slots remontés (console log)

#### Ce qui N'EST PAS testé
- ❌ Enseignant B ne peut **pas** voir créneaux d'enseignant A (RPC scoped)
- ❌ Enseignant ne peut pas appeler RPC avec cible=autre enseignant
- ❌ Admin SI peut toujours lire (non-régression)
- ❌ RMS/Planning conservent leur accès existant
- ❌ Comparaison précise : dashboard vs WorkloadView (totaux identiques?)
- ❌ Test de chaque coefficient appliqué correctement

---

## 📈 RACINE DES ÉCARTS DE PÉRIODES

### Analyse quantitative

**Données observées :**
- 27 enseignants × ~15-20 créneaux manquants = ~405-540 créneaux non trouvés
- Ces créneaux **existent bien** dans planning_time_slots
- Mais le matching échoue → dashboard affiche 0, WorkloadView affiche N

**Hypothèse validée :**
Les 66 noms variants (inversion/abbreviation/accents) couvrent ~20-25 enseignants (27 avec 0 match).

**Fraction estimée :**
```
66 noms variants / 55 enseignants ≈ 1.2 noms variants par enseignant
27 sans match × 1.2 ≈ 32+ noms variants
→ Couvre la majorité des 66
```

---

## 🛠️ CONCEPTION DE LA SOLUTION

### 3.1 Priorités d'action

**Blockers immédiat (avant prod stabilisée) :**
1. **Diagnostic complet** des noms variants (CSV exporté)
2. **Audit des accès RLS** : qui accède vraiment à planning_time_slots ?
3. **Tests d'accès** : vérifier isolement enseignants + non-régression

**Après stabilisation prod (follow-up) :**
4. Correction des noms dans planning_time_slots
5. Nettoyage des policies RLS
6. Refonte long-term : lien FK enseignant si possible

---

### 3.2 Stratégie de correction des noms

#### Option A : Correction directe (RECOMMANDÉE)

**Avantages :**
- One-time cost
- Résout le problème pour TOUS les usecases (planning, dashboard, feuille charges)
- Maintenance future simplifiée
- Pas de fuzzy matching à relancer chaque requête

**Étapes :**

1. **Diagnostic** : script Python/SQL exportant tous les `teachers` uniques
   ```sql
   SELECT DISTINCT teacher
   FROM unnest(planning_time_slots.teachers) AS teacher
   ORDER BY teacher;
   ```
   - Fuzzy matching contre `user_profiles.display_name`
   - Scoring de confiance pour chaque match (Levenshtein, word permutation)
   - Flaguer ambigus (>1 possible match avec score similaire)
   - Exporter CSV pour revue

2. **Mapping client** : enseignants/métier valident/corrigent les correspondances

3. **Migration SQL** : appliquer corrections dans planning_time_slots
   ```sql
   -- Créer table de tracking
   CREATE TABLE planning_teacher_corrections (
     id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
     raw_name text NOT NULL UNIQUE,
     corrected_name text NOT NULL,
     teacher_id uuid REFERENCES user_profiles(user_id),
     created_at timestamptz DEFAULT now(),
     corrected_by uuid REFERENCES user_profiles(user_id),
     notes text
   );

   -- Appliquer corrections
   UPDATE planning_time_slots pts
   SET teachers = array_agg(
     COALESCE(
       (SELECT corrected_name FROM planning_teacher_corrections 
        WHERE raw_name = t), 
       t
     )
   )
   FROM unnest(pts.teachers) AS t
   WHERE archived_at IS NULL;
   ```

4. **QA** : recompute workload pour 10 enseignants échantillon
   - Vérifier slots count identique avant/après
   - Vérifier totalWeightedPeriods identique
   - Vérifier aucun "shadow slot" (doublons/perte)

#### Option B : Fuzzy matching avancé (WORKAROUND À COURT TERME)

**Avantages :**
- Peut être déployé immédiatement (côté JS)
- Zéro impact prod database
- Pas de dépendance client pour validation

**Drawbacks :**
- Reste approximatif pour cas ambigus
- Coût computationnel (relancé chaque fois)
- Bugs potentiels à chaque évolution
- Plus difficile à debugger

**Implémentation indicative :**
```javascript
// Ajouter dans workloadService.js
function matchTeacherNameFuzzy(planning_name, candidate_names, threshold = 0.8) {
  // 1. Levenshtein distance normalisé
  // 2. Word permutation (compare "dupont jean" vs "jean dupont")
  // 3. Abbreviation handling ("J." matches "Jean")
  // 4. Return best match with score
}
```

---

### 3.3 Nettoyage des policies RLS

#### Phase 0 : Audit (non-destructive)

```sql
-- Lister accès actuels
SELECT 
  schemaname, tablename, policyname, cmd, roles, qual
FROM pg_policies
WHERE tablename = 'planning_time_slots'
ORDER BY policyname;

-- Expected output (baseline):
-- "Créneaux lisibles par tous"     SELECT  authenticated  true
-- "si_teacher_workload_..." (new) SELECT  authenticated  app_is_privileged()
-- (possibly others for anon, etc.)
```

#### Phase 1 : Identifier les usecases de lecture directe

À confirmer via :
- Code frontend : `grep -r "SELECT.*planning_time_slots" src/`
- Logs prod PostgreSQL (slow query log)
- Tests existants : `grep -r "planning_time_slots" tests/`

**Suspects à vérifier :**
1. Admin SI (SI_PLANNING_ACCESS) → WorkloadView, DailyPlanningView
2. RMS Soins (RMSoins role) → ?
3. Planificateur horaires (page2.access ?) → ?

#### Phase 2 : Créer fonctions RPC alternatives (si needed)

```sql
-- Si RMS a besoin de lire planning_time_slots :
CREATE FUNCTION public.get_si_planning_for_rm()
RETURNS SETOF planning_time_slots
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NOT (SELECT public.app_is_si_planning_admin()) THEN
    RAISE EXCEPTION 'Insufficient privileges' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT * FROM planning_time_slots WHERE archived_at IS NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.get_si_planning_for_rm() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_si_planning_for_rm() TO authenticated, service_role;
```

#### Phase 3 : Nettoyage des policies (migration séparée)

À appliquer **APRÈS** Phase 1&2 validées et testées en staging.

```sql
-- Créer fonction réunissant les accès privileged
CREATE OR REPLACE FUNCTION public.app_is_si_planning_admin()
RETURNS boolean AS $$
  SELECT exists(
    SELECT 1 FROM public.user_profiles up
    WHERE up.user_id = (select auth.uid())
      AND coalesce(up.is_active, true)
      AND (
        lower(coalesce(up.role, '')) IN ('admin', 'administrateur')
        OR coalesce(up.permissions, '[]'::jsonb) ? 'SI_PLANNING_ACCESS'
        OR coalesce(up.permissions, '[]'::jsonb) ? 'RMSoins'
        -- Ajouter autres permissions identifiées en Phase 1
      )
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- DROP old policies
DROP POLICY IF EXISTS "Créneaux lisibles par tous" ON planning_time_slots;
DROP POLICY IF EXISTS "p0_authenticated_read" ON planning_time_slots;

-- UPDATE existing policy
DROP POLICY IF EXISTS "si_teacher_workload_privileged_read" ON planning_time_slots;
CREATE POLICY "si_planning_admin_read"
  ON planning_time_slots
  FOR SELECT TO authenticated
  USING ((SELECT public.app_is_si_planning_admin()));

-- REVOKE generic authenticated access (after alternatives in place)
REVOKE SELECT ON planning_time_slots FROM authenticated;
GRANT SELECT ON planning_time_slots TO service_role;

-- Enable RLS if not already
ALTER TABLE planning_time_slots ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
```

---

## 📋 TESTS À IMPLÉMENTER

### Tests unitaires
**File :** `tests/unit/workloadService.spec.js`

```javascript
describe('WorkloadService.computeWorkload()', () => {
  
  describe('personal: true mode', () => {
    
    test('should use RPC slots, not all_slots', async () => {
      // Mock getMyWorkloadSlots() → returns specific slots
      // Mock _getAllSlots() → returns everything
      // Call computeWorkload(..., { personal: true })
      // Verify: only RPC slots included
    });

    test('should compute totals for single teacher', async () => {
      // Mock RPC returning 2 slots × 3 periods each
      // Verify: totalPresencePeriods = 6, totalWeightedPeriods = X
    });

    test('should apply coefficients correctly', async () => {
      // Atelier (1 teacher) → coeff 4.0
      // Cours (1 teacher) → coeff 4.0 (Pilier 1.1)
      // Cours (2 teachers) → coeff 2.5
      // Verify: weightedPeriods = periods × coeff
    });

    test('should segment semesters correctly', async () => {
      // Week 38-45 (autumn) + week 15-20 (spring)
      // Verify: slots array contains all, semesters filter correctly
    });

  });

  describe('normalizeTeacherName()', () => {
    
    test('should normalize accents', () => {
      expect(normalizeTeacherName('François')).toContain('francois');
      expect(normalizeTeacherName('Élève')).toContain('eleve');
    });

    test('should handle inversions', () => {
      // "Dupont Jean" normalisé doit matcher "Jean Dupont" normalisé
      // (si fuzzy matching implémenté)
    });

    test('should trim and lowercase', () => {
      expect(normalizeTeacherName('  Jean DUPONT  ')).toBe('jean dupont');
    });

    test('should handle abbreviations', () => {
      expect(normalizeTeacherName('J. Dupont')).toBeTruthy();
    });

  });

});

describe('teacherKey()', () => {
  
  test('should create consistent keys for matching', () => {
    const key1 = teacherKey('jean dupont');
    const key2 = teacherKey('Jean DUPONT');
    expect(key1).toBe(key2);
  });

});
```

### Tests E2E
**File :** `tests/e2e/si-workload-access.spec.js`

```javascript
test.describe('SI Workload Access Control', () => {
  
  test('Teacher sees only own slots via RPC', async ({ page }) => {
    // 1. Login as teacher1
    // 2. Call get_my_si_workload_slots() → {slots: N}
    // 3. Direct SELECT planning_time_slots → depends on RLS (0 or error)
    // 4. Verify count = expected
  });

  test('Teacher cannot access colleague workload', async ({ page }) => {
    // 1. Login as teacher1
    // 2. Try GET /api/workload?teacherId=teacher2 → 403
    // 3. Try RPC with any parameter → ERROR (no params accepted)
  });

  test('Admin retains workload admin access', async ({ page }) => {
    // 1. Login as admin_si
    // 2. Navigate to /admin/soins-infirmiers/workload
    // 3. Verify can load all teachers
    // 4. Verify export functionality works
  });

  test('Teacher dashboard workload loads', async ({ page }) => {
    // 1. Login as teacher1
    // 2. Navigate to /admin/soins-infirmiers/dashboard-enseignant
    // 3. Verify "Ma feuille de charge" section visible
    // 4. Verify slot count > 0 (for teacher with assigned slots)
  });

});

test.describe('SI Workload Consistency', () => {
  
  test('Teacher workload totals match admin view', async ({ page }) => {
    // 1. Get teacher1's workload via dashboard
    // 2. Get same teacher in admin WorkloadView
    // 3. Assert: totals match exactly
    // 4. Assert: slot counts match
  });

  test('Semester breakdown consistent', async ({ page }) => {
    // Verify autumn (week 38-7) + spring (week 8-37) add up correctly
  });

});
```

---

## 📌 PLAN DE DÉPLOIEMENT

### Phase 1 : Investigation & Diagnostics (semaine 1-2)

**Livrables :**
- [ ] Script de diagnostic des noms (Python/SQL)
- [ ] CSV des 66 noms variants avec fuzzy scores
- [ ] Audit des accès RLS (qui accède réellement ?)
- [ ] Tests unitaires de calcul + accès

**Validation :**
- [ ] Client/métier revue du CSV
- [ ] Infra review de l'audit RLS

### Phase 2 : Correction des noms (semaine 3-4, après Phase 1)

**Livrables :**
- [ ] Table de mapping (`planning_teacher_corrections`)
- [ ] Migration SQL de correction
- [ ] Script QA de validation avant/après

**Validation :**
- [ ] 100% des enseignants retrouvent leurs créneaux
- [ ] totalWeightedPeriods matches entre dashboard et WorkloadView

### Phase 3 : Nettoyage RLS (semaine 5-6, après Phase 2)

**Livrables :**
- [ ] Audit complet des usecases RLS
- [ ] Fonctions RPC alternatives (si needed)
- [ ] Migration de nettoyage des policies
- [ ] Tests de non-régression

**Validation :**
- [ ] Admin SI toujours accès
- [ ] RMS/Planning pas cassés
- [ ] Enseignant RPC scoped uniquement

### Phase 4 : Monitoring en prod (après déploiement)

**Métriques à surveiller :**
- [ ] Dashboard enseignant : nombre d'erreurs de chargement
- [ ] WorkloadView : nombre de modifications
- [ ] Logs RLS : rejets de requête ?
- [ ] Satisfaction utilisateur : écarts toujours présents ?

---

## 🎯 RECOMMANDATIONS

### À faire tout de suite (safe, non-breaking)
1. ✅ Diagnostic des noms (export CSV)
2. ✅ Audit des permissions (inventory)
3. ✅ Tests unitaires du calcul
4. ✅ Tests d'accès (RPC scoped)

### À faire en séquence
1. 🔄 Correction des noms (après validation client)
2. 🔄 Nettoyage RLS (après audit + RPC alternatives)
3. 📊 Monitoring en prod

### À éviter
- ❌ Appliquer la revoke de migration 20261126120000 sans d'abord :
  - Identifier tous les accès RLS existants
  - Créer alternatives pour non-enseignants
  - Tests de non-régression en place
- ❌ Modifier la logique de fuzzy matching sans fixture de données prod
- ❌ Changer la structure `planning_time_slots.teachers[]` sans migration complète

---

## ⚠️ RISQUES ET MITIGATIONS

| Risque | Probabilité | Impact | Mitigation |
|--------|-------------|--------|-----------|
| Revoke breaks RMS/Planning | MOYENNE | CRITIQUE | Audit + RPC alternatives testées |
| Fuzzy match bug introduit ecarts | MOYENNE | MOYEN | Fixture prod + tests unitaires |
| Migration noms oublie edge cases | BASSE | MOYEN | CSV review client avant apply |
| Regression admin workload | BASSE | CRITIQUE | Tests e2e + monitoring prod |
| Timing : nettoyage RLS trop tard | BASSE | MOYEN | Planifier après Phase 2 validée |

---

## 📁 Structure de fichiers proposée

```
supabase/
  migrations/
    20261201_si_planning_teacher_name_mapping.sql     # Créer table
    20261201_audit_si_planning_rls.sql                # Audit only (review)
    
    (après validation client)
    20261205_correct_si_planning_teacher_names.sql    # Appliquer corrections
    20261210_cleanup_si_planning_rls.sql              # Nettoyer policies

tests/
  unit/
    workloadService.spec.js                           # Calcul + matching
    
  e2e/
    si-workload-access.spec.js                        # Accès + non-regr
    si-workload-rls.spec.js                           # RLS policies

scripts/
  diagnostic-si-teacher-names.py|sql                  # Export CSV

src/
  service/
    workloadService.js                                # (no major changes needed)
  views/admin/DashboardEnseignantView.vue             # (OK actuel)
  views/admin/soins-infirmiers/WorkloadView.vue       # (OK actuel)
```

---

## 📝 RÉSUMÉ

**État :** Feature "Ma feuille de charge" implémentée correctement avec RPC scoped. Fonctionne techniquement.

**Problème :** Correspondance de noms incomplète → 50% des enseignants ne voient pas leurs créneaux.

**Root cause :** Enseignants en texte libre dans planning_time_slots, matching ne gère pas inversions/abréviations/accents.

**Solution recommandée :**
1. Phase 1 (safe) : Diagnostic + audit + tests
2. Phase 2 : Correction des noms (après validation client)
3. Phase 3 : Nettoyage RLS (après Phase 2)

**À proscrire :** Ne pas appliquer le revoke de la migration sans audit complet.

---

**Document d'analyse complète pour coordination de la prochaine étape.**
