# SYNTHÈSE EXÉCUTIVE : Feuille de charge SI

## ✅ État actuel

- **Feature implémentée** : bloc "Ma feuille de charge" sur dashboard enseignant
- **Sécurité** : RPC scoped `get_my_si_workload_slots()` active (migration 20261126120000)
- **Calcul** : réutilise workloadService existant, coefficients OK
- **Debug** : flag `window.__SI_TEACHER_DEBUG__` pour vérifier matching

## 🔴 Problème critique

**50% des enseignants (27/55) voient 0 créneaux instead de 15-20 réels**

**Cause :** Enseignants stockés en texte libre dans planning_time_slots → matching échoue pour :
- Inversions : "Dupont Jean" vs "Jean Dupont"
- Abréviations : "Legrand S." vs "Sophie Legrand"
- Accents : "Francois" vs "François"

**Impact :** 66 noms variants, ~405-540 créneaux invisibles

## ⚠️ Problèmes de permissions (non appliqués)

Deux policies coexistent → ambiguïté RLS
Migration 20261126120000 tentée revoke mais pas appliquée (risque : casser ~13 comptes RMS/Planning)

**Gaps de test :**
- ❌ Enseignant B ne peut pas voir créneaux d'enseignant A ?
- ❌ Admin SI peut toujours lire ?
- ❌ RMS/Planning conservent accès ?

## 🛠️ Plan d'action (4 phases)

### Phase 1 : Diagnostic (IMMÉDIAT, safe)
- Script: export tous les noms uniques du planning
- Fuzzy score chaque match
- CSV pour revue client/métier
- Audit RLS : qui accède vraiment ?
- Tests unitaires + e2e

### Phase 2 : Correction des noms (après Phase 1)
- Table `planning_teacher_corrections` (mapping)
- Migration SQL UPDATE planning_time_slots
- QA : comparer workload avant/après

### Phase 3 : Nettoyage RLS (après Phase 2)
- Audit complet des accès
- RPC alternatives pour RMS/Planning (si needed)
- Migration dédiée : cleanup policies
- Tests de non-régression

### Phase 4 : Monitoring prod
- Vérifier aucune régression
- Métriques dashboard/WorkloadView

## ❌ À proscrire

**NE PAS** appliquer `REVOKE select` de migration 20261126120000 sans d'abord :
- Audit complet des 13 accès RLS identifiés
- RPC alternatives créées + testées
- Tests de non-régression en place

**Risque :** Blocage de prod.

## 📌 Recommandations

1. **Immédiate (safe)** : Phase 1 (diagnostic + audit + tests)
2. **Après validation client** : Phase 2 (correction noms)
3. **Après Phase 2 validée** : Phase 3 (nettoyage RLS séparé)
4. **Post-déploiement** : Phase 4 (monitoring)

---

**L'implémentation actuelle est correcte techniquement.**
**Le problème est : correspondance de noms (data quality) + permissions non testées.**

Voir `si-workload-analysis.md` pour détails complets.
