<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useCraftStore } from '../stores/useCraftStore'
import type { DailyLog } from '../types/database'
import { Plus, Trash2, CheckCircle2, Copy } from 'lucide-vue-next'

const store = useCraftStore()
const DRAFT_KEY = 'craftdesk_daily_log_draft'

const selectedProjectId = ref('')
const logDate = ref(new Date().toISOString().slice(0, 10))
const workersCount = ref(1)
const hoursWorked = ref(8)
const hourlyRate = ref(22)
const tasksDescription = ref('')
const notes = ref('')

const selectedMaterialId = ref('')
const selectedMaterialQty = ref(1)
const addedMaterials = ref<
  { material_id: string; name: string; unit: string; quantity: number; unit_price: number }[]
>([])

const saving = ref(false)
const savedBanner = ref(false)

const editingLogId = ref<string | null>(null)
const editLogDate = ref('')
const editLogWorkers = ref(1)
const editLogHours = ref(8)
const editLogRate = ref(22)
const editLogTasks = ref('')

watch(
  () => store.projects,
  (list) => {
    if (!selectedProjectId.value && list.length > 0) {
      selectedProjectId.value = list[0].id
    }
  },
  { immediate: true }
)

watch(
  () => store.materials,
  (list) => {
    if (!selectedMaterialId.value && list.length > 0) {
      selectedMaterialId.value = list[0].id
    }
  },
  { immediate: true }
)

onMounted(() => {
  const rawDraft = localStorage.getItem(DRAFT_KEY)
  if (rawDraft) {
    try {
      const d = JSON.parse(rawDraft)
      if (d.selectedProjectId) selectedProjectId.value = d.selectedProjectId
      if (d.logDate) logDate.value = d.logDate
      if (d.workersCount) workersCount.value = d.workersCount
      if (d.hoursWorked) hoursWorked.value = d.hoursWorked
      if (d.hourlyRate) hourlyRate.value = d.hourlyRate
      if (d.tasksDescription) tasksDescription.value = d.tasksDescription
      if (d.notes) notes.value = d.notes
      if (Array.isArray(d.addedMaterials)) addedMaterials.value = d.addedMaterials
    } catch {
      // Ignora rascunho inválido
    }
  }
})

watch(
  [selectedProjectId, logDate, workersCount, hoursWorked, hourlyRate, tasksDescription, notes, addedMaterials],
  () => {
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        selectedProjectId: selectedProjectId.value,
        logDate: logDate.value,
        workersCount: workersCount.value,
        hoursWorked: hoursWorked.value,
        hourlyRate: hourlyRate.value,
        tasksDescription: tasksDescription.value,
        notes: notes.value,
        addedMaterials: addedMaterials.value
      })
    )
  },
  { deep: true }
)

function copyLastLog() {
  const last = store.dailyLogs[0]
  if (!last) return
  selectedProjectId.value = last.project_id
  workersCount.value = Number(last.workers_count)
  hoursWorked.value = Number(last.hours_worked)
  hourlyRate.value = Number(last.hourly_rate_snapshot)
  tasksDescription.value = last.tasks_description || ''
  notes.value = last.notes || ''
}

function addMaterial() {
  const mat = store.materials.find(m => m.id === selectedMaterialId.value)
  if (!mat || selectedMaterialQty.value <= 0) return

  addedMaterials.value.push({
    material_id: mat.id,
    name: mat.name,
    unit: mat.unit,
    quantity: selectedMaterialQty.value,
    unit_price: Number(mat.sale_price)
  })
  selectedMaterialQty.value = 1
}

function removeMaterial(index: number) {
  addedMaterials.value.splice(index, 1)
}

const totalHours = computed(() => (workersCount.value || 0) * (hoursWorked.value || 0))
const laborValue = computed(() => totalHours.value * (hourlyRate.value || 0))
const materialsValue = computed(() =>
  addedMaterials.value.reduce((acc, m) => acc + m.quantity * m.unit_price, 0)
)
const dayTotal = computed(() => laborValue.value + materialsValue.value)

async function saveDailyLog() {
  if (!selectedProjectId.value || saving.value) return
  saving.value = true
  try {
    await store.addDailyLog({
      project_id: selectedProjectId.value,
      log_date: logDate.value,
      workers_count: workersCount.value,
      hours_worked: hoursWorked.value,
      hourly_cost_snapshot: 12,
      hourly_rate_snapshot: hourlyRate.value,
      tasks_description: tasksDescription.value.trim(),
      notes: notes.value.trim(),
      materials_used: [...addedMaterials.value]
    })

    tasksDescription.value = ''
    notes.value = ''
    addedMaterials.value = []
    localStorage.removeItem(DRAFT_KEY)
    savedBanner.value = true
    setTimeout(() => (savedBanner.value = false), 3000)
  } finally {
    saving.value = false
  }
}

function startEditLog(log: DailyLog) {
  editingLogId.value = log.id
  editLogDate.value = log.log_date
  editLogWorkers.value = Number(log.workers_count)
  editLogHours.value = Number(log.hours_worked)
  editLogRate.value = Number(log.hourly_rate_snapshot)
  editLogTasks.value = log.tasks_description || ''
}

function cancelEditLog() {
  editingLogId.value = null
}

async function saveLogEdit(id: string) {
  const current = store.dailyLogs.find(l => l.id === id)
  if (!current) return
  await store.updateDailyLog(id, {
    project_id: current.project_id,
    log_date: editLogDate.value,
    workers_count: editLogWorkers.value,
    hours_worked: editLogHours.value,
    hourly_rate_snapshot: editLogRate.value,
    tasks_description: editLogTasks.value.trim() || null,
    notes: current.notes ?? null
  })
  editingLogId.value = null
}

async function handleDeleteLog(id: string) {
  await store.deleteDailyLog(id)
}
</script>

<template>
  <div class="space-y-6 max-w-3xl text-charcoal">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-charcoal">Diário de Obra</h1>
        <p class="text-sm text-slate-teal">Registo rápido de horas, equipa e materiais gastos no dia</p>
      </div>

      <button
        v-if="store.dailyLogs.length"
        type="button"
        @click="copyLastLog"
        class="inline-flex items-center gap-2 bg-white hover:bg-canvas border border-sand/60 text-charcoal text-xs font-semibold px-3.5 py-2 rounded-lg shadow-2xs"
      >
        <Copy class="w-4 h-4 text-petrol" />
        Copiar Último Registo
      </button>
    </div>

    <div
      v-if="savedBanner"
      class="flex items-center gap-2 p-3 rounded-lg bg-petrol/15 border border-petrol/40 text-petrol text-sm font-medium"
    >
      <CheckCircle2 class="w-5 h-5" />
      Apontamento guardado no diário!
    </div>

    <!-- Formulário de Novo Registo -->
    <form @submit.prevent="saveDailyLog" class="bg-white border border-sand/50 rounded-xl p-5 space-y-5 shadow-xs">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label class="block text-sm font-medium text-charcoal mb-1">Obra / Cliente</label>
          <select
            v-model="selectedProjectId"
            class="w-full bg-canvas border border-sand/60 rounded-lg px-3 py-2.5 text-charcoal"
          >
            <option v-for="p in store.projects" :key="p.id" :value="p.id">
              {{ p.name }}
            </option>
          </select>
        </div>

        <div>
          <label class="block text-sm font-medium text-charcoal mb-1">Data</label>
          <input
            v-model="logDate"
            type="date"
            class="w-full bg-canvas border border-sand/60 rounded-lg px-3 py-2.5 text-charcoal"
          />
        </div>
      </div>

      <div class="grid grid-cols-3 gap-3">
        <div>
          <label class="block text-sm font-medium text-charcoal mb-1">Trabalhadores</label>
          <input
            v-model.number="workersCount"
            type="number"
            min="1"
            class="w-full bg-canvas border border-sand/60 rounded-lg px-3 py-2.5 text-charcoal"
          />
        </div>
        <div>
          <label class="block text-sm font-medium text-charcoal mb-1">Horas (cada)</label>
          <input
            v-model.number="hoursWorked"
            type="number"
            step="0.5"
            min="0.5"
            class="w-full bg-canvas border border-sand/60 rounded-lg px-3 py-2.5 text-charcoal"
          />
        </div>
        <div>
          <label class="block text-sm font-medium text-charcoal mb-1">Valor/Hora (€)</label>
          <input
            v-model.number="hourlyRate"
            type="number"
            step="0.5"
            class="w-full bg-canvas border border-sand/60 rounded-lg px-3 py-2.5 text-charcoal"
          />
        </div>
      </div>

      <div>
        <label class="block text-sm font-medium text-charcoal mb-1">Trabalhos Realizados</label>
        <textarea
          v-model="tasksDescription"
          rows="2"
          placeholder="Ex: Montagem de módulos inferiores da cozinha e ajuste de frentes..."
          class="w-full bg-canvas border border-sand/60 rounded-lg px-3 py-2.5 text-charcoal placeholder:text-slate-teal/70"
        />
      </div>

      <div>
        <label class="block text-sm font-medium text-charcoal mb-1">Notas / Ocorrências (opcional)</label>
        <input
          v-model="notes"
          placeholder="Ex: Falta de ferragens, atraso de entrega..."
          class="w-full bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm placeholder:text-slate-teal/70"
        />
      </div>

      <div class="border-t border-sand/40 pt-4 space-y-3">
        <label class="block text-sm font-semibold text-charcoal">Materiais Gastos Hoje</label>
        <div class="flex flex-col sm:flex-row gap-2">
          <select
            v-model="selectedMaterialId"
            class="flex-1 bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm"
          >
            <option v-for="m in store.materials" :key="m.id" :value="m.id">
              {{ m.name }} ({{ Number(m.sale_price).toFixed(2) }} € / {{ m.unit }})
            </option>
          </select>
          <input
            v-model.number="selectedMaterialQty"
            type="number"
            step="0.1"
            min="0.1"
            class="w-full sm:w-24 bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm"
          />
          <button
            type="button"
            @click="addMaterial"
            class="inline-flex items-center justify-center gap-1 bg-petrol hover:bg-timber text-white px-4 py-2 rounded-lg text-sm font-medium"
          >
            <Plus class="w-4 h-4" /> Adicionar
          </button>
        </div>

        <ul v-if="addedMaterials.length" class="space-y-2">
          <li
            v-for="(item, idx) in addedMaterials"
            :key="idx"
            class="flex items-center justify-between bg-canvas px-3 py-2 rounded-lg border border-sand/40 text-sm text-charcoal"
          >
            <span>{{ item.name }} — <strong>{{ item.quantity }} {{ item.unit }}</strong></span>
            <div class="flex items-center gap-3">
              <span class="text-slate-teal">{{ (item.quantity * item.unit_price).toFixed(2) }} €</span>
              <button type="button" @click="removeMaterial(idx)" class="text-timber hover:text-copper">
                <Trash2 class="w-4 h-4" />
              </button>
            </div>
          </li>
        </ul>
      </div>

      <div class="bg-canvas border border-sand/40 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span class="text-slate-teal">
          Total do dia: <strong class="text-charcoal">{{ totalHours }}h</strong> · Mão de obra
          <strong class="text-charcoal">{{ laborValue.toFixed(2) }} €</strong> · Materiais
          <strong class="text-charcoal">{{ materialsValue.toFixed(2) }} €</strong>
        </span>
        <span class="font-bold text-petrol text-base">{{ dayTotal.toFixed(2) }} € (s/ IVA)</span>
      </div>

      <button
        type="submit"
        :disabled="saving || !selectedProjectId"
        class="w-full bg-copper hover:bg-timber disabled:opacity-60 text-white font-bold py-3 rounded-lg transition-colors"
      >
        {{ saving ? 'A guardar...' : 'Guardar Registo do Dia' }}
      </button>
    </form>

    <!-- Lista de Registos Guardados com Editar / Apagar -->
    <div class="bg-white border border-sand/50 rounded-xl p-5 space-y-3 shadow-xs">
      <h2 class="text-lg font-semibold text-charcoal">Registos Guardados</h2>

      <div
        v-for="log in store.dailyLogs"
        :key="log.id"
        class="p-3.5 rounded-lg bg-canvas border border-sand/40 space-y-2"
      >
        <template v-if="editingLogId === log.id">
          <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              v-model="editLogDate"
              type="date"
              class="bg-white border border-sand/60 rounded px-2.5 py-1.5 text-sm text-charcoal"
            />
            <input
              v-model.number="editLogWorkers"
              type="number"
              min="1"
              placeholder="Trab."
              class="bg-white border border-sand/60 rounded px-2.5 py-1.5 text-sm text-charcoal"
            />
            <input
              v-model.number="editLogHours"
              type="number"
              step="0.5"
              min="0.5"
              placeholder="Horas"
              class="bg-white border border-sand/60 rounded px-2.5 py-1.5 text-sm text-charcoal"
            />
            <input
              v-model.number="editLogRate"
              type="number"
              step="0.5"
              placeholder="€/h"
              class="bg-white border border-sand/60 rounded px-2.5 py-1.5 text-sm text-charcoal"
            />
          </div>
          <input
            v-model="editLogTasks"
            placeholder="Trabalhos realizados..."
            class="w-full bg-white border border-sand/60 rounded px-2.5 py-1.5 text-sm text-charcoal"
          />
          <div class="flex justify-end gap-2">
            <button
              type="button"
              @click="saveLogEdit(log.id)"
              class="bg-petrol hover:bg-timber text-white text-xs font-semibold px-3 py-1.5 rounded-lg"
            >
              Guardar
            </button>
            <button
              type="button"
              @click="cancelEditLog"
              class="bg-white border border-sand/60 text-charcoal text-xs font-medium px-3 py-1.5 rounded-lg"
            >
              Cancelar
            </button>
          </div>
        </template>

        <template v-else>
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p class="font-semibold text-charcoal text-sm">
                {{ log.log_date }} — {{ store.projects.find(p => p.id === log.project_id)?.name || 'Obra' }}
              </p>
              <p class="text-xs text-slate-teal">{{ log.tasks_description || 'Sem descrição' }}</p>
              <p v-if="log.materials_used?.length" class="text-xs text-copper font-medium mt-1">
                Materiais: {{ log.materials_used.map(m => `${m.quantity} ${m.unit} ${m.name}`).join(', ') }}
              </p>
            </div>

            <div class="flex items-center gap-3 text-xs shrink-0">
              <span class="font-semibold text-petrol">
                {{ Number(log.hours_worked) * Number(log.workers_count) }}h ·
                {{ (Number(log.hours_worked) * Number(log.workers_count) * Number(log.hourly_rate_snapshot)).toFixed(2) }} €
              </span>
              <button type="button" @click="startEditLog(log)" class="text-petrol hover:text-copper font-semibold">
                Editar
              </button>
              <button type="button" @click="handleDeleteLog(log.id)" class="text-slate-teal hover:text-copper font-semibold">
                Apagar
              </button>
            </div>
          </div>
        </template>
      </div>

      <p v-if="store.dailyLogs.length === 0" class="text-sm text-slate-teal">
        Ainda não existem apontamentos registados.
      </p>
    </div>
  </div>
</template>