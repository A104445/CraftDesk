import { createRouter, createWebHistory } from 'vue-router'
import { supabase } from '../lib/supabase'
import LoginView from '../views/LoginView.vue'
import DashboardView from '../views/DashboardView.vue'
import DailyLogView from '../views/DailyLogView.vue'
import ProjectsView from '../views/ProjectsView.vue'
import QuotesView from '../views/QuotesView.vue'
import MaterialsView from '../views/MaterialsView.vue'
import InventoryView from '../views/InventoryView.vue'
import ClientsView from '../views/ClientsView.vue'
import ReportsView from '../views/ReportsView.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: LoginView, meta: { public: true } },
    { path: '/', name: 'dashboard', component: DashboardView },
    { path: '/diario', name: 'daily-log', component: DailyLogView },
    { path: '/obras', name: 'projects', component: ProjectsView },
    { path: '/orcamentos', name: 'quotes', component: QuotesView },
    { path: '/materiais', name: 'materials', component: MaterialsView },
    { path: '/inventario', name: 'inventory', component: InventoryView },
    { path: '/clientes', name: 'clients', component: ClientsView },
    { path: '/relatorios', name: 'reports', component: ReportsView }
  ]
})

router.beforeEach(async (to) => {
  const { data } = await supabase.auth.getSession()
  const isLoggedIn = !!data.session

  if (!to.meta.public && !isLoggedIn) {
    return '/login'
  }
  if (to.path === '/login' && isLoggedIn) {
    return '/'
  }
})