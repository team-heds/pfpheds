# Plan de développement ticket 669

### Phase 1 : Investigation & Diagnostics (semaine 1-2)

**Livrables :**
- [OK] Script de diagnostic des noms (Python/SQL)
- [OK] CSV des 66 noms variants avec fuzzy scores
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
