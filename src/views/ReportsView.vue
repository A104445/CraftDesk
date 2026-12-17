<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useCraftStore } from '../stores/useCraftStore'
import { Receipt, BarChart3, Printer } from 'lucide-vue-next'

const store = useCraftStore()

const activeTab = ref<'extrato' | 'resumo'>('extrato')
const selectedClientId = ref('')
const selectedMonth = ref(new Date().toISOString().slice(0, 7)) // YYYY-MM
const applyIva = ref(false)

watch(
  () => store.clients,
  (list) => {
    if (!selectedClientId.value && list.length > 0) {
      selectedClientId.value = list[0].id
    }
  },
  { immediate: true }
)

const selectedClient = computed(() =>
  store.clients.find(c => c.id === selectedClientId.value) || null
)

// Extrato / Fecho de conta por cliente e mês
const clientStatement = computed(() => {
  const clientProjectIds = store.projects
    .filter(p => p.client_id === selectedClientId.value)
    .map(p => p.id)

  const logs = store.dailyLogs
    .filter(l => {
      const matchesProject = clientProjectIds.includes(l.project_id)
      const matchesMonth = !selectedMonth.value || l.log_date.startsWith(selectedMonth.value)
      return matchesProject && matchesMonth
    })
    .map(l => {
      const hours = Number(l.hours_worked) * Number(l.workers_count)
      const laborValue = hours * Number(l.hourly_rate_snapshot)
      const materialsValue = (l.materials_used || []).reduce(
        (acc, m) => acc + Number(m.quantity) * Number(m.unit_price),
        0
      )
      return {
        ...l,
        projectName: store.projects.find(p => p.id === l.project_id)?.name || 'Obra',
        totalHours: hours,
        laborValue,
        materialsValue,
        rowTotal: laborValue + materialsValue
      }
    })

  const totalHours = logs.reduce((acc, l) => acc + l.totalHours, 0)
  const laborTotal = logs.reduce((acc, l) => acc + l.laborValue, 0)
  const materialsTotal = logs.reduce((acc, l) => acc + l.materialsValue, 0)
  const subtotal = laborTotal + materialsTotal
  const iva = applyIva.value ? subtotal * 0.23 : 0

  return {
    logs,
    totalHours,
    laborTotal,
    materialsTotal,
    subtotal,
    iva,
    grandTotal: subtotal + iva
  }
})

// Resumo global do mês
const monthlySummary = computed(() => {
  const logs = store.dailyLogs.filter(
    l => !selectedMonth.value || l.log_date.startsWith(selectedMonth.value)
  )

  let hours = 0
  let totalCost = 0
  let totalRevenue = 0

  logs.forEach(log => {
    const h = Number(log.hours_worked) * Number(log.workers_count)
    hours += h
    totalCost += h * Number(log.hourly_cost_snapshot)
    totalRevenue += h * Number(log.hourly_rate_snapshot)

    ;(log.materials_used || []).forEach(m => {
      const catMat = store.materials.find(item => item.id === m.material_id)
      const unitCost = catMat ? Number(catMat.cost_price) : Number(m.unit_price) * 0.7
      totalCost += Number(m.quantity) * unitCost
      totalRevenue += Number(m.quantity) * Number(m.unit_price)
    })
  })

  return {
    hours,
    totalCost,
    totalRevenue,
    grossMargin: totalRevenue - totalCost
  }
})

function printStatement() {
  window.print()
}
</script>

<template>
  <div class="space-y-6 text-charcoal">
    <!-- Cabeçalho e Seletor de Vista -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
      <div>
        <h1 class="text-2xl font-bold text-charcoal">Relatórios</h1>
        <p class="text-sm text-slate-teal">Fecho de contas por cliente e resumo financeiro mensal</p>
      </div>

      <!-- Abas simples -->
      <div class="inline-flex bg-white border border-sand/60 rounded-xl p-1 shadow-2xs self-start">
        <button
          type="button"
          @click="activeTab = 'extrato'"
          class="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
          :class="activeTab === 'extrato'
            ? 'bg-[#19404C] text-white'
            : 'text-charcoal/75 hover:text-charcoal'"
        >
          <Receipt class="w-4 h-4" />
          Fecho de Conta
        </button>

        <button
          type="button"
          @click="activeTab = 'resumo'"
          class="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
          :class="activeTab === 'resumo'
            ? 'bg-[#19404C] text-white'
            : 'text-charcoal/75 hover:text-charcoal'"
        >
          <BarChart3 class="w-4 h-4" />
          Resumo do Mês
        </button>
      </div>
    </div>

    <!-- ========================================== -->
    <!-- ABA 1: FECHO DE CONTA POR CLIENTE          -->
    <!-- ========================================== -->
    <div v-if="activeTab === 'extrato'" class="space-y-5">
      <!-- Barra de Filtros Simples -->
      <div class="bg-white border border-sand/50 rounded-xl p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4 shadow-xs print:hidden">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
          <div>
            <label class="block text-xs font-semibold text-slate-teal mb-1">1. Escolher Cliente</label>
            <select
              v-model="selectedClientId"
              class="w-full bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm font-medium"
            >
              <option v-for="c in store.clients" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-teal mb-1">2. Mês</label>
            <input
              v-model="selectedMonth"
              type="month"
              class="w-full bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm font-medium"
            />
          </div>

          <div class="flex items-center sm:pb-2">
            <label class="flex items-center gap-2 text-sm font-medium text-charcoal cursor-pointer">
              <input v-model="applyIva" type="checkbox" class="w-4 h-4 rounded border-sand" />
              Acrescentar IVA (23%)
            </label>
          </div>
        </div>

        <button
          type="button"
          @click="printStatement"
          class="inline-flex items-center justify-center gap-2 bg-copper hover:bg-timber text-white font-semibold px-4 py-2.5 rounded-lg text-sm shrink-0"
        >
          <Printer class="w-4 h-4" /> Imprimir / PDF
        </button>
      </div>

      <!-- Resumo Rápido em 3 Blocos Claros -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="bg-white border border-sand/50 rounded-xl p-4 shadow-xs">
          <span class="text-xs text-slate-teal font-medium">Mão de Obra ({{ clientStatement.totalHours }}h)</span>
          <p class="text-2xl font-bold text-charcoal mt-1">{{ clientStatement.laborTotal.toFixed(2) }} €</p>
        </div>

        <div class="bg-white border border-sand/50 rounded-xl p-4 shadow-xs">
          <span class="text-xs text-slate-teal font-medium">Materiais Aplicados</span>
          <p class="text-2xl font-bold text-charcoal mt-1">{{ clientStatement.materialsTotal.toFixed(2) }} €</p>
        </div>

        <div class="bg-white border-2 border-petrol/40 rounded-xl p-4 shadow-xs">
          <span class="text-xs text-petrol font-semibold">
            Total a Cobrar {{ applyIva ? '(c/ IVA 23%)' : '(s/ IVA)' }}
          </span>
          <p class="text-2xl font-bold text-petrol mt-1">{{ clientStatement.grandTotal.toFixed(2) }} €</p>
        </div>
      </div>

      <!-- Tabela Limpa de Serviços -->
      <div class="bg-white border border-sand/50 rounded-xl overflow-hidden shadow-xs">
        <div class="px-5 py-3.5 border-b border-sand/40 flex items-center justify-between bg-canvas/50">
          <div>
            <h2 class="font-bold text-charcoal text-base">
              {{ selectedClient?.name || 'Extrato de Serviço' }}
            </h2>
            <p class="text-xs text-slate-teal">
              Período: {{ selectedMonth || 'Todos os meses' }}
              <span v-if="selectedClient?.nif"> · NIF: {{ selectedClient.nif }}</span>
            </p>
          </div>
          <span class="text-xs font-semibold text-slate-teal">
            {{ clientStatement.logs.length }} {{ clientStatement.logs.length === 1 ? 'dia registado' : 'dias registados' }}
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead class="bg-canvas text-petrol border-b border-sand/50 text-xs uppercase">
              <tr>
                <th class="px-4 py-3 font-semibold">Data</th>
                <th class="px-4 py-3 font-semibold">Obra / Trabalho</th>
                <th class="px-4 py-3 font-semibold text-right">Horas</th>
                <th class="px-4 py-3 font-semibold text-right">Materiais</th>
                <th class="px-4 py-3 font-semibold text-right">Total Dia</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-sand/30">
              <tr v-for="log in clientStatement.logs" :key="log.id" class="hover:bg-canvas/50">
                <td class="px-4 py-3 whitespace-nowrap font-medium text-charcoal align-top">
                  {{ log.log_date }}
                </td>
                <td class="px-4 py-3 align-top">
                  <p class="font-semibold text-charcoal">{{ log.projectName }}</p>
                  <p class="text-xs text-slate-teal">{{ log.tasks_description || 'Sem descrição' }}</p>
                  <p v-if="log.materials_used?.length" class="text-xs text-copper mt-1">
                    + {{ log.materials_used.map(m => `${m.quantity} ${m.unit} ${m.name}`).join(', ') }}
                  </p>
                </td>
                <td class="px-4 py-3 text-right whitespace-nowrap align-top">
                  <span class="font-medium text-charcoal">{{ log.totalHours }}h</span>
                  <span class="block text-xs text-slate-teal">{{ log.laborValue.toFixed(2) }} €</span>
                </td>
                <td class="px-4 py-3 text-right whitespace-nowrap align-top text-slate-teal">
                  {{ log.materialsValue.toFixed(2) }} €
                </td>
                <td class="px-4 py-3 text-right whitespace-nowrap align-top font-bold text-petrol">
                  {{ log.rowTotal.toFixed(2) }} €
                </td>
              </tr>

              <tr v-if="clientStatement.logs.length === 0">
                <td colspan="5" class="px-4 py-8 text-center text-slate-teal">
                  Não existem registos para este cliente neste mês.
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Rodapé com Totais Finais -->
        <div v-if="clientStatement.logs.length > 0" class="bg-canvas/70 border-t border-sand/50 px-5 py-4 flex flex-col items-end gap-1 text-sm">
          <div class="flex justify-between w-full sm:w-64 text-slate-teal">
            <span>Subtotal:</span>
            <span class="font-medium text-charcoal">{{ clientStatement.subtotal.toFixed(2) }} €</span>
          </div>
          <div v-if="applyIva" class="flex justify-between w-full sm:w-64 text-slate-teal">
            <span>IVA (23%):</span>
            <span class="font-medium text-charcoal">{{ clientStatement.iva.toFixed(2) }} €</span>
          </div>
          <div class="flex justify-between w-full sm:w-64 text-base font-bold text-petrol pt-1 border-t border-sand/40">
            <span>Total Final:</span>
            <span>{{ clientStatement.grandTotal.toFixed(2) }} €</span>
          </div>
        </div>
      </div>
    </div>

    <!-- ========================================== -->
    <!-- ABA 2: RESUMO GLOBAL DO MÊS                -->
    <!-- ========================================== -->
    <div v-else class="space-y-5">
      <div class="bg-white border border-sand/50 rounded-xl p-4 flex items-center justify-between gap-4 shadow-xs">
        <div>
          <h2 class="font-semibold text-charcoal">Mês em Análise</h2>
          <p class="text-xs text-slate-teal">Soma de todas as obras e clientes no mês escolhido</p>
        </div>
        <input
          v-model="selectedMonth"
          type="month"
          class="bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm font-medium"
        />
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white border border-sand/50 rounded-xl p-5 shadow-xs">
          <span class="text-xs text-slate-teal font-medium">Horas Trabalhadas</span>
          <p class="text-3xl font-bold text-charcoal mt-2">{{ monthlySummary.hours }}h</p>
        </div>

        <div class="bg-white border border-sand/50 rounded-xl p-5 shadow-xs">
          <span class="text-xs text-slate-teal font-medium">Valor Faturável (s/ IVA)</span>
          <p class="text-3xl font-bold text-petrol mt-2">{{ monthlySummary.totalRevenue.toFixed(2) }} €</p>
        </div>

        <div class="bg-white border border-sand/50 rounded-xl p-5 shadow-xs">
          <span class="text-xs text-slate-teal font-medium">Custo Interno Estimado</span>
          <p class="text-3xl font-bold text-timber mt-2">{{ monthlySummary.totalCost.toFixed(2) }} €</p>
        </div>

        <div class="bg-white border border-sand/50 rounded-xl p-5 shadow-xs">
          <span class="text-xs text-slate-teal font-medium">Lucro / Margem Bruta</span>
          <p class="text-3xl font-bold text-copper mt-2">{{ monthlySummary.grossMargin.toFixed(2) }} €</p>
        </div>
      </div>
    </div>
  </div>
</template>