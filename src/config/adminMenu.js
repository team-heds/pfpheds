import { gamificationFeatures } from '@/config/gamificationFeatures'

/**
 * Menu Admin Restructuré par Filière
 *
 * Structure:
 * 1. Admin Général - Dashboard et configuration système
 * 2. Physiothérapie - Formation Pratique/PFP + Gamification
 * 3. Soins Infirmiers - Académique
 * 4. Général - Outils transversaux
 */

export default [
  // ========================================
  // 📊 ADMIN GÉNÉRAL - Configuration système
  // ========================================
  {
    label: 'Admin Général',
    icon: 'pi pi-cog',
    items: [
      {
        label: 'Vue générale',
        icon: 'pi pi-chart-bar',
        items: [
          { label: 'Dashboard Général', icon: 'pi pi-chart-bar', to: '/admin' }
        ]
      },
      {
        label: 'Utilisateurs & Rôles',
        icon: 'pi pi-users',
        items: [
          { label: 'Utilisateurs', icon: 'pi pi-users', to: '/user_list' },
         // { label: 'Gestion Rôles par Filière', icon: 'pi pi-id-card', to: '/admin/role-management' },
          { label: 'Rôles Utilisateurs', icon: 'pi pi-user-edit', to: '/admin/manage-user-roles' }
        ]
      },
      {
        label: 'Sécurité & Accès',
        icon: 'pi pi-shield',
        items: [
          { label: 'RBAC (Rôles & Permissions)', icon: 'pi pi-shield', to: '/admin/security/rbac' },
          { label: 'Permissions', icon: 'pi pi-lock', to: '/permissions' },
          { label: 'Routes & Accès', icon: 'pi pi-sitemap', to: '/router-inspector' }
        ]
      },
      {
        label: 'Configuration',
        icon: 'pi pi-cog',
        items: [
          { label: 'Éditeur de Routes', icon: 'pi pi-sitemap', to: '/admin/routes-editor' },
          { label: 'Paramètres', icon: 'pi pi-wrench', to: '/admin/settings' },
          { label: 'Diagnostic Supabase', icon: 'pi pi-database', to: '/admin/supabase-diagnostic' }
        ]
      }
    ]
  },

  // ========================================
  // 🏔️ ALP'IN PHYSIO - Association étudiante
  // ========================================
  {
    label: "Alp'in Physio",
    icon: 'pi pi-compass',
    items: [
      { label: 'Tableau de bord', icon: 'pi pi-th-large', to: '/admin/alpinphysio' },
      { label: 'Événements', icon: 'pi pi-calendar', to: '/admin/alpinphysio/events' },
      { label: 'Présences', icon: 'pi pi-users', to: '/admin/alpinphysio/presences' },
      { label: 'Matériel', icon: 'pi pi-box', to: '/admin/alpinphysio/materiel' },
      { label: 'Demandes', icon: 'pi pi-inbox', to: '/admin/alpinphysio/demandes' },
      { label: 'Site vitrine', icon: 'pi pi-desktop', to: '/admin/alpinphysio/site' },
      { label: 'Équipe & accès', icon: 'pi pi-id-card', to: '/admin/alpinphysio/equipe' }
    ]
  },

  // ========================================
  // 🏃 PHYSIOTHÉRAPIE - Formation Pratique & Gamification
  // ========================================
  {
    label: 'Physiothérapie',
    icon: 'pi pi-heart',
    items: [
      // Dashboard
      { label: 'Dashboard PFP', icon: 'pi pi-chart-bar', to: '/admin/dashboard-pfp' },
      { label: 'Jobmatching', icon: 'pi pi-briefcase', to: '/admin/jobmatching' },

      // Données de base
      {
        label: 'Données FP',
        icon: 'pi pi-database',
        items: [
          { label: 'Étudiants', icon: 'pi pi-users', to: '/admin/formation-pratique/etudiants' },
          { label: 'Institutions', icon: 'pi pi-building', to: '/admin/formation-pratique/institutions' },
          { label: 'Enseignants Physio', icon: 'pi pi-book', to: '/admin/formation-pratique/enseignants' },
          { label: 'Praticiens Formateurs', icon: 'pi pi-user-plus', to: '/admin/formation-pratique/praticiens-formateur' },
          { label: 'Places', icon: 'pi pi-map-marker', to: '/admin/formation-pratique/places' }
        ]
      },

      // Gestion administrative
      {
        label: 'Gestion FP',
        icon: 'pi pi-cog',
        items: [
          { label: 'Mon Profil Répondant', icon: 'pi pi-user', to: '/admin/formation-pratique/profil-repondant' },
          { label: 'Gestion Signatures', icon: 'pi pi-pencil', to: '/admin/formation-pratique/management-repondant-signature' },
          // { label: 'Management Places', icon: 'pi pi-map-marker', to: '/admin/formation-pratique/management-places' }
        ]
      },

      // Votations
      {
        label: 'Votations',
        icon: 'pi pi-check-square',
        items: [
          { label: 'Gestion Offres', icon: 'pi pi-cog', to: '/admin/formation-pratique/gestion-offres' },
          { label: 'Votation lésé', icon: 'pi pi-sliders-h', to: '/admin/formation-pratique/votation-lese' },
          { label: 'Votation PFP', icon: 'pi pi-check-square', to: '/admin/formation-pratique/votation-pfp' },
          { label: 'Places Assignées', icon: 'pi pi-map-marker', to: '/admin/formation-pratique/places-assignees' },
          { label: 'Validation Places', icon: 'pi pi-check-circle', to: '/admin/formation-pratique/validation-places' },
          { label: 'Validation PFP', icon: 'pi pi-check-circle', to: '/admin/formation-pratique/validation-pfp' }
        ]
      },

      // Secrétariat FP
      {
        label: 'Secrétariat FP',
        icon: 'pi pi-folder',
        items: [
          { label: 'Vue d\'ensemble FP', icon: 'pi pi-th-large', to: '/admin/formation-pratique/secretariat/vue-ensemble' },
          { label: 'Vérification Critères', icon: 'pi pi-check-circle', to: '/admin/formation-pratique/secretariat/verification-criteres' },
          { label: 'Suivi Institutions', icon: 'pi pi-building', to: '/admin/formation-pratique/secretariat/suivi-institutions' },
          { label: 'Couverture des stages', icon: 'pi pi-chart-pie', to: '/admin/formation-pratique/secretariat/couverture-stages' },
          { label: 'Suivi Envoi Offres', icon: 'pi pi-send', to: '/admin/formation-pratique/secretariat/suivi-offres-institutions' },
          { label: 'Tableau Offres', icon: 'pi pi-table', to: '/admin/formation-pratique/secretariat/tableau-offres' },
          { label: 'Récap PFP Notes', icon: 'pi pi-file', to: '/admin/formation-pratique/secretariat/recap-pfp-notes' },
          { label: 'Récap CPT Évaluation', icon: 'pi pi-star', to: '/admin/formation-pratique/secretariat/recap-cpt-evaluation' },
          { label: 'Suivi Cas Particuliers', icon: 'pi pi-exclamation-triangle', to: '/admin/formation-pratique/secretariat/suivi-cas-particuliers' },
          { label: 'Centre d\'Alertes', icon: 'pi pi-bell', to: '/admin/formation-pratique/secretariat/alertes' }
        ]
      },

      ...(gamificationFeatures.userJourney ? [{
        label: 'Gamification',
        icon: 'pi pi-star-fill',
        items: [
          { label: 'Dashboard Gamification', icon: 'pi pi-chart-bar', to: '/admin/dashboard-gamification' },
          { label: 'Gestion Défis', icon: 'pi pi-flag-fill', to: '/admin/gamification/challenges' },
          { label: 'Gestion Quêtes', icon: 'pi pi-compass', to: '/admin/gamification/quests' },
          { label: 'Gestion Badges', icon: 'pi pi-shield', to: '/admin/gamification/badges' },
          { label: 'Gestion Utilisateurs', icon: 'pi pi-users', to: '/admin/gamification/users' },
          { label: 'Gestion Maisons', icon: 'pi pi-home', to: '/admin/gamification/houses' },
          ...(gamificationFeatures.treasureHunt ? [{ label: 'Chasse au trésor', icon: 'pi pi-map', to: '/chasse-au-tresor/gestion' }] : []),
          { label: 'Analytics & Statistiques', icon: 'pi pi-chart-line', to: '/admin/gamification/analytics' }
        ]
      }] : [])
    ]
  },

  // ========================================
  // 🏥 SOINS INFIRMIERS - Académique
  // ========================================
  {
    label: 'Soins Infirmiers',
    icon: 'pi pi-heart-fill',
    items: [
      { label: 'Secrétariat SI', icon: 'pi pi-th-large', to: '/admin/soins-infirmiers/dashboard' },
      { label: 'Espace RM Soins', icon: 'pi pi-chart-line', to: '/admin/dashboard-rm' },
      { label: 'Espace enseignant Soins', icon: 'pi pi-graduation-cap', to: '/admin/soins-infirmiers/dashboard-enseignant' },
      { label: 'Cours en postulation', icon: 'pi pi-thumbs-up', to: '/admin/soins-infirmiers/cours-postulation' },
      {
        label: 'Planning',
        icon: 'pi pi-calendar',
        items: [
          { label: 'Structure Mini Brique', icon: 'pi pi-th-large', to: '/admin/planning' },
          { label: 'Vue Hebdomadaire', icon: 'pi pi-calendar', to: '/admin/planning/weekly' },
          { label: 'Vue Journalière / Salles', icon: 'pi pi-building', to: '/admin/soins-infirmiers/planning-journalier' },
          { label: 'Feuille de charges', icon: 'pi pi-chart-bar', to: '/admin/soins-infirmiers/feuille-de-charges' },
          { label: 'Qualité du planning', icon: 'pi pi-shield', to: '/admin/soins-infirmiers/qualite-planning' },
          { label: 'Gestion Planning', icon: 'pi pi-pencil', to: '/admin/planning/manage' },
          { label: 'Années Académiques', icon: 'pi pi-calendar-plus', to: '/admin/planning/years' }
        ]
      },
      {
        label: 'Ressources',
        icon: 'pi pi-database',
        items: [
          { label: 'Enseignants SI', icon: 'pi pi-users', to: '/admin/teachers-si' },
          { label: 'Modules', icon: 'pi pi-book', to: '/admin/modules' },
          { label: 'Contenu Multimédia', icon: 'pi pi-video', to: '/admin/academic/video-library' }
        ]
      },
      { label: 'Ticket Tâches', icon: 'pi pi-check-square', to: '/admin/academic/kanban' }
    ]
  },

  // ========================================
  // 🔧 GÉNÉRAL - Outils transversaux (masqué pour la présentation FP Physio)
  // ========================================
  {
    label: 'Général',
    icon: 'pi pi-box',
    items: [
      {
        label: 'Outils',
        icon: 'pi pi-wrench',
        items: [
          {
            label: 'Médias',
            icon: 'pi pi-video',
            items: [
              { label: 'Administration Modules', icon: 'pi pi-folder', to: '/admin/modules' },
              { label: 'Hub Multimédia', icon: 'pi pi-play-circle', to: '/media' },
              { label: 'Modules Vidéo', icon: 'pi pi-list', to: '/modules' },
              { label: 'Test Vimeo', icon: 'pi pi-external-link', to: '/vimeo-test' }
            ]
          },
          { label: 'Feedbacka', icon: 'pi pi-comments', to: '/admin/tools/feedbacka' },
          { label: 'Care-Convers', icon: 'pi pi-heart', to: '/care-convers' },
          { label: 'Capsules Insuffisance Rhénale', icon: 'pi pi-book', to: '/capsules-insuffisance-renale' }
        ]
      }
    ]
  }
];
