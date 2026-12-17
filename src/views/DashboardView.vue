<script setup lang="ts">
import { computed } from 'vue'
import { useCraftStore } from '../stores/useCraftStore'
import { PlusCircle, Clock, Hammer, Euro } from 'lucide-vue-next'

const store = useCraftStore()

const activeProjects = computed(() => store.projects.filter(p => p.status === 'ativa'))
const totalHoursMonth = computed(() =>
  store.dailyLogs.reduce((acc, log) => acc + log.hours_worked * log.workers_count, 0)
)
const totalBillableEstimate = computed(() =>
  store.dailyLogs.reduce((acc, log) => {
    const labor = log.hours_worked * log.workers_count * log.hourly_rate_snapshot
    const mats = log.materials_used.reduce((mAcc, m) => mAcc + m.quantity * m.unit_price, 0)
    return acc + labor + mats
  }, 0)
)
</script>

<template>
  <div class="space-y-6 text-charcoal">
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-charcoal">Painel Inicial</h1>
        <p class="text-sm text-slate-teal">Resumo rápido das obras e registos do mês</p>
      </div>
      <router-link
        to="/diario"
        class="inline-flex items-center justify-center gap-2 bg-copper hover:bg-timber text-white font-semibold px-4 py-2.5 rounded-lg transition-colors shadow-xs"
      >
        <PlusCircle class="w-5 h-5" />
        Registar Dia de Obra
      </router-link>
    </div>

    <!-- KPIs -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="bg-white border border-sand/50 rounded-xl p-5 shadow-xs">
        <div class="flex items-center justify-between text-slate-teal text-sm font-medium">
          <span>Obras Ativas</span>
          <Hammer class="w-4 h-4 text-petrol" />
        </div>
        <p class="text-3xl font-bold text-charcoal mt-2">{{ activeProjects.length }}</p>
      </div>

      <div class="bg-white border border-sand/50 rounded-xl p-5 shadow-xs">
        <div class="flex items-center justify-between text-slate-teal text-sm font-medium">
          <span>Horas Registadas (Total)</span>
          <Clock class="w-4 h-4 text-petrol" />
        </div>
        <p class="text-3xl font-bold text-charcoal mt-2">{{ totalHoursMonth }}h</p>
      </div>

      <div class="bg-white border border-sand/50 rounded-xl p-5 shadow-xs">
        <div class="flex items-center justify-between text-slate-teal text-sm font-medium">
          <span>Valor Produzido (s/ IVA)</span>
          <Euro class="w-4 h-4 text-copper" />
        </div>
        <p class="text-3xl font-bold text-petrol mt-2">{{ totalBillableEstimate.toFixed(2) }} €</p>
      </div>
    </div>

    <!-- Últimos Registos -->
    <div class="bg-white border border-sand/50 rounded-xl p-5 shadow-xs">
      <h2 class="text-lg font-semibold text-charcoal mb-4">Últimos Apontamentos</h2>
      <div class="space-y-3">
        <div
          v-for="log in store.dailyLogs"
          :key="log.id"
          class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-lg bg-canvas border border-sand/40"
        >
          <div>
            <p class="font-semibold text-charcoal">
              {{ store.projects.find(p => p.id === log.project_id)?.name || 'Obra' }}
            </p>
            <p class="text-sm text-slate-teal">{{ log.tasks_description }}</p>
          </div>
          <div class="text-sm sm:text-right">
            <span class="text-copper font-semibold">{{ log.hours_worked }}h × {{ log.workers_count }} trab.</span>
            <p class="text-xs text-slate-teal">{{ log.log_date }}</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>