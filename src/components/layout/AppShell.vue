<script setup lang="ts">
import {
  LayoutDashboard,
  ClipboardList,
  Users,
  Package,
  Boxes,
  FileText,
  Hammer,
  BarChart3,
  LogOut
} from 'lucide-vue-next'
import { useRoute, useRouter } from 'vue-router'
import { supabase } from '../../lib/supabase'

const route = useRoute()
const router = useRouter()

const navItems = [
  { name: 'Painel', path: '/', icon: LayoutDashboard },
  { name: 'Diário', path: '/diario', icon: ClipboardList },
  { name: 'Obras', path: '/obras', icon: Hammer },
  { name: 'Orçamentos', path: '/orcamentos', icon: FileText },
  { name: 'Materiais', path: '/materiais', icon: Package },
  { name: 'Inventário', path: '/inventario', icon: Boxes },
  { name: 'Clientes', path: '/clientes', icon: Users },
  { name: 'Relatórios', path: '/relatorios', icon: BarChart3 }
]

async function handleLogout() {
  await supabase.auth.signOut()
  router.push('/login')
}
</script>

<template>
  <div class="min-h-screen bg-canvas text-charcoal flex flex-col md:flex-row">
    <!-- Sidebar Desktop em azul-petróleo escuro (#19404C) -->
    <aside class="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-[#19404C] text-white border-r border-[#122f38] print:hidden">
      <div class="h-16 flex items-center gap-2.5 px-6 border-b border-white/10">
        <span class="w-3 h-3 rounded-full bg-copper"></span>
        <span class="text-xl font-bold tracking-tight text-white">CraftDesk</span>
      </div>

      <nav class="flex-1 px-3 py-4 space-y-1">
        <router-link
          v-for="item in navItems"
          :key="item.path"
          :to="item.path"
          class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors"
          :class="route.path === item.path
            ? 'bg-white/15 text-white font-semibold border border-sand/40'
            : 'text-white/75 hover:bg-white/10 hover:text-white'"
        >
          <component
            :is="item.icon"
            class="w-5 h-5"
            :class="route.path === item.path ? 'text-copper' : 'text-sand'"
          />
          {{ item.name }}
        </router-link>
      </nav>

      <div class="p-3 border-t border-white/10">
        <button
          type="button"
          @click="handleLogout"
          class="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-white/75 hover:bg-white/10 hover:text-sand transition-colors"
        >
          <LogOut class="w-5 h-5 text-sand" />
          Terminar sessão
        </button>
      </div>
    </aside>

    <!-- Conteúdo Principal Claro -->
    <main class="flex-1 md:pl-64 print:pl-0 pb-20 md:pb-8">
      <div class="max-w-6xl mx-auto p-4 sm:p-6 text-charcoal">
        <slot />
      </div>
    </main>

    <!-- Navegação Inferior Mobile em azul-petróleo escuro (#19404C) -->
    <nav class="md:hidden fixed bottom-0 inset-x-0 bg-[#19404C] border-t border-white/10 flex overflow-x-auto px-1 py-1.5 z-50 shadow-sm print:hidden">
      <router-link
        v-for="item in navItems"
        :key="item.path"
        :to="item.path"
        class="flex-1 min-w-[64px] flex flex-col items-center gap-1 px-1.5 py-1 rounded-md text-[11px] whitespace-nowrap transition-colors"
        :class="route.path === item.path ? 'bg-white/15 text-white font-semibold' : 'text-white/70'"
      >
        <component :is="item.icon" class="w-4 h-4" :class="route.path === item.path ? 'text-copper' : 'text-sand'" />
        <span>{{ item.name }}</span>
      </router-link>
      <button
        type="button"
        @click="handleLogout"
        class="min-w-[64px] flex flex-col items-center gap-1 px-1.5 py-1 rounded-md text-[11px] whitespace-nowrap text-white/70 hover:text-sand"
      >
        <LogOut class="w-4 h-4 text-sand" />
        <span>Sair</span>
      </button>
    </nav>
  </div>
</template>