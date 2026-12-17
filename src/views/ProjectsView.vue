<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useCraftStore } from '../stores/useCraftStore'
import type { ProjectBillingType, ProjectStatus } from '../types/database'
import { Plus, MapPin, Clock, AlertTriangle, CheckCircle2 } from 'lucide-vue-next'

const store = useCraftStore()

const name = ref('')
const location = ref('')
const clientId = ref<string | null>(null)
const billingType = ref<ProjectBillingType>('orcamento_fechado')
const saving = ref(false)

watch(
  () => store.clients,
  (list) => {
    if (!clientId.value && list.length > 0) {
      clientId.value = list[0].id
    }
  },
  { immediate: true }
)

async function handleAddProject() {
  if (!name.value.trim() || saving.value) return
  saving.value = true
  try {
    await store.addProject({
      name: name.value.trim(),
      location: location.value.trim() || undefined,
      client_id: clientId.value,
      billing_type: billingType.value
    })
    name.value = ''
    location.value = ''
  } finally {
    saving.value = false
  }
}

async function changeStatus(projectId: string, event: Event) {
  const target = event.target as HTMLSelectElement
  await store.updateProjectStatus(projectId, target.value as ProjectStatus)
}

const projectsWithComparison = computed(() =>
  store.projects.map(project => {
    const logs = store.dailyLogs.filter(l => l.project_id === project.id)
    const realHours = logs.reduce((acc, l) => acc + Number(l.hours_worked) * Number(l.workers_count), 0)
    const realMaterialsValue = logs.reduce(
      (acc, l) => acc + (l.materials_used || []).reduce((mAcc, m) => mAcc + Number(m.quantity) * Number(m.unit_price), 0),
      0
    )
    const realLaborValue = logs.reduce(
      (acc, l) => acc + Number(l.hours_worked) * Number(l.workers_count) * Number(l.hourly_rate_snapshot),
      0
    )
    const realTotalValue = realLaborValue + realMaterialsValue

    const linkedQuote = project.quote_id ? store.quotes.find(q => q.id === project.quote_id) : null
    const plannedHours = linkedQuote ? linkedQuote.labor_hours : null
    const plannedSubtotal = linkedQuote ? linkedQuote.subtotal : null

    const hoursPct = plannedHours && plannedHours > 0 ? Math.min(100, Math.round((realHours / plannedHours) * 100)) : 0
    const hoursOverrun = plannedHours !== null && realHours > plannedHours
    const budgetOverrun = plannedSubtotal !== null && realTotalValue > plannedSubtotal

    const clientName = store.clients.find(c => c.id === project.client_id)?.name || 'Sem cliente'

    return {
      ...project,
      clientName,
      logsCount: logs.length,
      realHours,
      realTotalValue,
      plannedHours,
      plannedSubtotal,
      hoursPct,
      hoursOverrun,
      budgetOverrun
    }
  })
)
</script>

<template>
  <div class="space-y-6 text-charcoal">
    <div>
      <h1 class="text-2xl font-bold text-charcoal">Obras</h1>
      <p class="text-sm text-slate-teal">Comparação entre previsto no orçamento e trabalho real registado no diário</p>
    </div>

    <!-- Nova obra -->
    <form @submit.prevent="handleAddProject" class="bg-white border border-sand/50 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 shadow-xs">
      <input v-model="name" placeholder="Nome da obra..." class="sm:col-span-2 bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm" />
      <select v-model="clientId" class="bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm">
        <option :value="null">Sem cliente</option>
        <option v-for="c in store.clients" :key="c.id" :value="c.id">{{ c.name }}</option>
      </select>
      <input v-model="location" placeholder="Local / morada..." class="bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm" />
      <select v-model="billingType" class="bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm">
        <option value="orcamento_fechado">Orçamento fechado</option>
        <option value="administracao_direta">Administração direta</option>
      </select>
      <button type="submit" :disabled="saving" class="inline-flex items-center justify-center gap-1 bg-copper hover:bg-timber text-white font-semibold px-4 py-2 rounded-lg text-sm">
        <Plus class="w-4 h-4" /> Nova Obra
      </button>
    </form>

    <!-- Lista de obras -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div
        v-for="p in projectsWithComparison"
        :key="p.id"
        class="bg-white border border-sand/50 rounded-xl p-5 space-y-3.5 shadow-xs"
      >
        <div class="flex items-start justify-between gap-2">
          <div>
            <h2 class="text-lg font-semibold text-charcoal">{{ p.name }}</h2>
            <p class="text-xs text-slate-teal">
              {{ p.clientName }} ·
              <span class="font-medium text-timber">
                {{ p.billing_type === 'orcamento_fechado' ? 'Orçamento fechado' : 'Administração direta' }}
              </span>
            </p>
          </div>

          <select
            :value="p.status"
            @change="changeStatus(p.id, $event)"
            class="text-xs px-2.5 py-1 rounded-full bg-sand/30 text-petrol font-semibold border border-sand/50"
          >
            <option value="ativa">Ativa</option>
            <option value="concluida">Concluída</option>
            <option value="faturada">Faturada</option>
          </select>
        </div>

        <p v-if="p.location" class="flex items-center gap-1.5 text-xs text-slate-teal">
          <MapPin class="w-3.5 h-3.5 text-timber" /> {{ p.location }}
        </p>

        <!-- Barra Previsto vs Real (quando existe orçamento associado) -->
        <div v-if="p.plannedHours !== null" class="bg-canvas border border-sand/40 rounded-lg p-3 space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="font-medium text-charcoal flex items-center gap-1">
              <AlertTriangle v-if="p.hoursOverrun" class="w-3.5 h-3.5 text-copper" />
              <CheckCircle2 v-else class="w-3.5 h-3.5 text-petrol" />
              Horas: {{ p.realHours }}h / {{ p.plannedHours }}h previstas
            </span>
            <span :class="p.hoursOverrun ? 'text-copper font-bold' : 'text-petrol font-semibold'">
              {{ p.hoursOverrun ? `+${(p.realHours - p.plannedHours).toFixed(1)}h acima` : `${p.hoursPct}%` }}
            </span>
          </div>

          <div class="w-full h-2 bg-sand/30 rounded-full overflow-hidden">
            <div
              class="h-full rounded-full transition-all"
              :class="p.hoursOverrun ? 'bg-copper' : 'bg-petrol'"
              :style="{ width: `${p.hoursPct}%` }"
            ></div>
          </div>

          <div v-if="p.plannedSubtotal !== null" class="flex justify-between text-xs text-slate-teal pt-1">
            <span>Orçamentado (s/ IVA): <strong class="text-charcoal">{{ p.plannedSubtotal.toFixed(2) }} €</strong></span>
            <span>
              Desvio:
              <strong :class="p.budgetOverrun ? 'text-copper' : 'text-petrol'">
                {{ (p.realTotalValue - p.plannedSubtotal) >= 0 ? '+' : '' }}{{ (p.realTotalValue - p.plannedSubtotal).toFixed(2) }} €
              </strong>
            </span>
          </div>
        </div>

        <p v-else-if="p.notes" class="text-xs text-charcoal bg-canvas border border-sand/40 rounded-lg p-2.5">
          {{ p.notes }}
        </p>

        <div class="grid grid-cols-3 gap-2 pt-2 border-t border-sand/40 text-center">
          <div class="bg-canvas border border-sand/30 rounded-lg p-2">
            <span class="text-[11px] text-slate-teal block">Registos</span>
            <strong class="text-sm text-charcoal">{{ p.logsCount }}</strong>
          </div>
          <div class="bg-canvas border border-sand/30 rounded-lg p-2">
            <span class="text-[11px] text-slate-teal flex items-center justify-center gap-1">
              <Clock class="w-3 h-3 text-copper" /> Horas Reais
            </span>
            <strong class="text-sm text-copper">{{ p.realHours }}h</strong>
          </div>
          <div class="bg-canvas border border-sand/30 rounded-lg p-2">
            <span class="text-[11px] text-slate-teal block">Acumulado (s/ IVA)</span>
            <strong class="text-sm text-petrol">{{ p.realTotalValue.toFixed(2) }} €</strong>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>