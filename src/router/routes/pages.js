// Pages remplacées par un écran mobile : chargées seulement quand elles s'affichent.
import { loadWhenShown } from '@/router/loadWhenShown'
// Routes pages principales & navigation
export default [
  { path: '/map', component: loadWhenShown(() => import('@/views/home/MapView.vue'), 'MapView'), name: 'Map', meta: { requiresAuth: true } },
  { path: '/institution', component: loadWhenShown(() => import('@/views/institutions/Institution.vue'), 'Institution'), name: 'Institution', meta: { title: 'Institutions', requiresAuth: true } },
  { path: '/place', redirect: '/institution' },
  { path: '/terms_of_use', component: () => import('@/views/home/TermsView.vue'), name: 'TermsOfUse', meta: { requiresAuth: true } },
  { path: '/info_externe', component: () => import('@/views/home/InfoExterneView.vue'), name: 'InfoExterne', meta: { requiresAuth: true } },
  { path: '/history', component: () => import('@/views/home/HistoryView.vue'), name: 'HistoriquePFP', meta: { requiresAuth: true } },
  {
    path: '/documents_pfp',
    alias: ['/documents', '/document_pfp'],
    component: () => import('@/views/home/DocumentsView.vue'),
    name: 'DocumentsPFP',
    meta: { requiresAuth: true }
  },
  { path: '/push', redirect: '/settings' },
  { path: '/push2', redirect: '/settings' },
  { path: '/role-management', component: () => import('@/views/home/RoleManagement.vue'), name: 'RoleManagement', meta: { requiresAuth: true } },
  { path: '/router-inspector', component: () => import('@/views/home/RouterView.vue'), name: 'RouterInspector', meta: { requiresAuth: true, need: ['super.all'] } },
  { path: '/permissions', component: () => import('@/views/home/PermissionsView.vue'), name: 'PermissionsView', meta: { requiresAuth: true, need: 'admin' } },
  { path: '/feedbacka/:id', component: () => import('@/views/pages/FeedbackaStudentView.vue'), name: 'FeedbackaStudentView', props: true, meta: { title: 'Feedback', requiresAuth: true } },
  { path: '/jobmatching', component: () => import('@/views/jobmatching/JobmatchingGate.vue'), props: { load: () => import('@/views/jobmatching/JobmatchingHomeView.vue') }, name: 'JobmatchingHome', meta: { requiresAuth: false, hideMobileNav: true, immersive: true, title: 'jobmatching' } },
  { path: '/jobmatching/publier', component: () => import('@/views/jobmatching/JobmatchingGate.vue'), props: { load: () => import('@/views/jobmatching/JobmatchingPublishView.vue') }, name: 'JobmatchingPublish', meta: { requiresAuth: false, hideMobileNav: true, immersive: true, title: 'Publier une offre' } },
  { path: '/jobmatching/matching', component: () => import('@/views/jobmatching/JobmatchingGate.vue'), props: { load: () => import('@/views/jobmatching/JobmatchingMatchView.vue') }, name: 'JobmatchingMatch', meta: { requiresAuth: true, loginRedirect: true, hideMobileNav: true, immersive: true, title: 'Matching' } },
  { path: '/jobmatching/mon-espace', component: () => import('@/views/jobmatching/JobmatchingGate.vue'), props: { load: () => import('@/views/jobmatching/JobmatchingSpaceView.vue') }, name: 'JobmatchingSpace', meta: { requiresAuth: true, loginRedirect: true, hideMobileNav: true, immersive: true, title: 'Mon espace jobmatching' } },
  { path: '/alpinphysio', component: () => import('@/views/associations/AlpinPhysioView.vue'), name: 'AlpinPhysio', meta: { requiresAuth: false, hideMobileNav: true, immersive: true } },
  { path: '/docs/primevue', component: () => import('@/views/documentation/PrimeVueDocsView.vue'), name: 'PrimeVueDocs', meta: { requiresAuth: true, need: ['super.all'] } },
]
