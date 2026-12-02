# PROCHAINES ÉTAPES : Feuille de charge SI

## 🎯 Priorités (cette semaine)

### 1. Diagnostic des noms (1-2 jours)
**Objectif :** Exporter CSV des 66 noms variants pour revue

```sql
-- Query : tous les teachers uniques dans planning_time_slots
SELECT DISTINCT teacher
FROM unnest(planning_time_slots.teachers) AS teacher
WHERE archived_at IS NULL
ORDER BY teacher;
```

**Livrables :**
- [ ] Script SQL/Python
- [ ] CSV : raw_name | match_score | best_match | confidence | status
- [ ] Report : X% exact match, Y% zero match, Z% ambiguous

**Remise à :** Client/métier pour validation

---

### 2. Audit des permissions (1-2 jours)
**Objectif :** Identifier qui accède vraiment à planning_time_slots

**Checklist :**
- [ ] Lister policies actuelles sur planning_time_slots (13 comptes touchés identifiés)
- [ ] Grep code : qui fait `SELECT planning_time_slots` ?
- [ ] Vérifier logs prod : quel role accède réellement ?
- [ ] Identifier si RMS/Planning utilisent SELECT direct ou RPC

**Suspects à checker :**
```
1. Admin SI (SI_PLANNING_ACCESS) → WorkloadView, DailyPlanningView
2. RMS Soins → ?
3. Planificateur horaires → ?
```

**Remise à :** Infra/DB team pour validation

---

### 3. Tests (2-3 jours)

#### Unit tests : `tests/unit/workloadService.spec.js`
- [ ] personal: true uses RPC only (not all_slots)
- [ ] Coefficients applied correctly (4.0, 2.5, 2.2, 1.6)
- [ ] normalizeTeacherName() : accents, trim, parse
- [ ] Semester segmentation (autumn S38-7 + spring S8-37)

#### E2E tests : `tests/e2e/si-workload-access.spec.js`
- [ ] Teacher sees own slots via RPC
- [ ] Teacher cannot see colleague workload (RPC scoped)
- [ ] Admin SI retains access
- [ ] RMS/Planning not broken
- [ ] Dashboard totals match WorkloadView

---

## 🔄 Après validation client/infra (semaine 2-4)

### 4. Correction des noms
**Si client valide le CSV** :
- [ ] Créer table `planning_teacher_corrections`
- [ ] Migration : UPDATE planning_time_slots
- [ ] QA : comparer workload avant/après

---

### 5. Nettoyage RLS
**Si audit RLS complet** :
- [ ] Créer RPC alternatives pour RMS/Planning (si needed)
- [ ] Migration dédiée : cleanup policies
- [ ] Tests de non-régression

---

## ⚠️ Points critiques (à ne pas faire)

### ❌ N'appliquez PAS le revoke de migration 20261126120000
```sql
REVOKE select ON planning_time_slots FROM anon, authenticated;
```

**Pourquoi :**
- Bloque tout le monde (y compris admin) avant RLS
- 13 comptes perdront accès
- Doit être fait APRÈS :
  - Audit complet des accès
  - RPC alternatives créées
  - Tests en place

### ❌ N'appliquez PAS de fuzzy matching en production immédiatement
- Reste approximatif pour cas ambigus
- Coût computationnel (relancé chaque fois)
- Bugs potentiels à chaque évolution

### ❌ N'appliquez PAS la correction des noms sans validation client
- Risque : corriger vers mauvais enseignant
- Besoin : revue du CSV par métier

---

## 📋 Checklist avant prod

**Phase 1 (diagnostic) - cette semaine :**
- [ ] CSV des noms exporté
- [ ] Audit RLS documenté
- [ ] Tests unitaires passent
- [ ] Tests e2e passent

**Phase 2 (correction) - après validation :**
- [ ] Client a validé le CSV
- [ ] Infra a validé l'audit RLS
- [ ] Table de mapping créée
- [ ] Migration testée en staging

**Phase 3 (RLS cleanup) - après Phase 2 :**
- [ ] RPC alternatives créées (si RMS/Planning ont besoin)
- [ ] Migration RLS testée
- [ ] Tests de non-régression passent

**Phase 4 (prod) - après Phase 3 :**
- [ ] Monitoring en place
- [ ] Logs produit activés
- [ ] Alert si regression

---

## 🚀 État de la feature pour users

**MAINTENANT :** Feature est usable. Enseignants avec match exact (28/55) voient tous leurs créneaux.

**APRÈS Phase 2 :** Feature sera complète pour tous (55/55 enseignants).

---

## 📞 Dépendances

| Étape | Dépend de | Propriétaire |
|-------|-----------|------------|
| Phase 1 | Rien | Dev |
| Phase 2 | Phase 1 + validation client | Dev + Métier |
| Phase 3 | Phase 2 + audit RLS | Dev + Infra |
| Phase 4 | Phase 3 | Dev + Infra |

---

## 🎓 Ressources

- Analyse complète : `.claude/si-workload-analysis.md`
- Synthèse : `.claude/si-workload-summary.md`
- Code : `src/service/workloadService.js`, `src/views/admin/DashboardEnseignantView.vue`
- Migration : `supabase/migrations/20261126120000_secure_si_teacher_workload.sql`

---

**À démarrer immédiatement : Phase 1 (diagnostic + audit + tests)**
