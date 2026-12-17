<!-- src/views/QuotesView.vue -->
<script setup lang="ts">
import { ref, computed } from 'vue'
import { useCraftStore } from '../stores/useCraftStore'
import { Plus, Trash2, Hammer } from 'lucide-vue-next'

const store = useCraftStore()

const title = ref('')
const clientId = ref(store.clients[0]?.id || null)
const marginPct = ref(15)
const ivaPct = ref(23)

const selectedMaterialId = ref(store.materials[0]?.id || '')
const itemQty = ref(1)
const extraLaborHours = ref(19)
const extraLaborRate = ref(22)

const draftItems = ref<{
  id: string
  description: string
  unit: string
  quantity: number
  unit_cost: number
  unit_price: number
  is_labor?: boolean
}[]>([])

const quotes = ref<{
  id: string
  client_id: string | null
  title: string
  status: 'rascunho' | 'enviado' | 'adjudicado' | 'recusado'
  margin_pct: number
  iva_pct: number
  subtotal: number
  iva_amount: number
  total: number
  labor_hours: number
}[]>([])

function addCatalogItem() {
  const mat = store.materials.find(m => m.id === selectedMaterialId.value)
  if (!mat || itemQty.value <= 0) return

  draftItems.value.push({
    id: crypto.randomUUID(),
    description: mat.name,
    unit: mat.unit,
    quantity: itemQty.value,
    unit_cost: mat.cost_price,
    unit_price: mat.sale_price
  })
  itemQty.value = 1
}

function addLaborItem() {
  if (extraLaborHours.value <= 0) return
  draftItems.value.push({
    id: crypto.randomUUID(),
    description: 'Mão de obra prevista',
    unit: 'h',
    quantity: extraLaborHours.value,
    unit_cost: 12,
    unit_price: extraLaborRate.value,
    is_labor: true
  })
}

function removeItem(index: number) {
  draftItems.value.splice(index, 1)
}

const baseSale = computed(() =>
  draftItems.value.reduce((acc, item) => acc + item.quantity * item.unit_price, 0)
)
const subtotalWithMargin = computed(() => baseSale.value * (1 + marginPct.value / 100))
const ivaAmount = computed(() => subtotalWithMargin.value * (ivaPct.value / 100))
const grandTotal = computed(() => subtotalWithMargin.value + ivaAmount.value)

async function saveQuote() {
  if (!title.value.trim() || draftItems.value.length === 0) return

  await store.addQuote({
    client_id: clientId.value,
    title: title.value.trim(),
    margin_pct: marginPct.value,
    iva_pct: ivaPct.value,
    items: [...draftItems.value]
  })

  title.value = ''
  draftItems.value = []
}

async function awardAndCreateProject(quoteId: string) {
  await store.awardQuote(quoteId)
}
</script>

<template>
  <div class="space-y-6 text-charcoal">
    <div>
      <h1 class="text-2xl font-bold text-charcoal">Orçamentos</h1>
      <p class="text-sm text-slate-teal">Materiais, horas previstas, margem, IVA e conversão em obra</p>
    </div>

    <div class="bg-white border border-sand/50 rounded-xl p-5 space-y-4 shadow-xs">
      <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <input
          v-model="title"
          placeholder="Título (ex: Roupeiro quarto principal)..."
          class="sm:col-span-2 bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm"
        />
        <select v-model="clientId" class="bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm">
          <option v-for="c in store.clients" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
        <div class="flex gap-2">
          <input v-model.number="marginPct" type="number" min="0" placeholder="Margem %" class="w-1/2 bg-canvas border border-sand/60 rounded-lg px-2 py-2 text-charcoal text-sm" />
          <select v-model.number="ivaPct" class="w-1/2 bg-canvas border border-sand/60 rounded-lg px-2 py-2 text-charcoal text-sm">
            <option :value="23">IVA 23%</option>
            <option :value="6">IVA 6%</option>
            <option :value="0">IVA 0% / Auto</option>
          </select>
        </div>
      </div>

      <div class="flex flex-col sm:flex-row gap-2 pt-2 border-t border-sand/40">
        <select v-model="selectedMaterialId" class="flex-1 bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm">
          <option v-for="m in store.materials" :key="m.id" :value="m.id">
            {{ m.name }} ({{ m.sale_price.toFixed(2) }} € / {{ m.unit }})
          </option>
        </select>
        <input v-model.number="itemQty" type="number" step="0.5" min="0.5" class="w-full sm:w-24 bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm" />
        <button
          type="button"
          @click="addCatalogItem"
          class="inline-flex items-center justify-center gap-1 bg-petrol hover:bg-timber text-white px-4 py-2 rounded-lg text-sm font-medium"
        >
          <Plus class="w-4 h-4" /> Material
        </button>
      </div>

      <div class="flex flex-col sm:flex-row gap-2">
        <div class="flex items-center gap-2 flex-1 bg-canvas border border-sand/50 rounded-lg px-3 py-2 text-sm">
          <span class="text-slate-teal">Horas:</span>
          <input v-model.number="extraLaborHours" type="number" step="0.5" min="0.5" class="w-20 bg-white border border-sand/60 rounded px-2 py-1 text-charcoal" />
          <span class="text-slate-teal">€/h:</span>
          <input v-model.number="extraLaborRate" type="number" step="0.5" min="0" class="w-20 bg-white border border-sand/60 rounded px-2 py-1 text-charcoal" />
        </div>
        <button
          type="button"
          @click="addLaborItem"
          class="inline-flex items-center justify-center gap-1 bg-petrol hover:bg-timber text-white px-4 py-2 rounded-lg text-sm font-medium"
        >
          <Plus class="w-4 h-4" /> Mão de Obra
        </button>
      </div>

      <ul v-if="draftItems.length" class="divide-y divide-sand/30 border border-sand/40 rounded-lg bg-canvas">
        <li v-for="(item, idx) in draftItems" :key="item.id" class="flex items-center justify-between px-3 py-2 text-sm text-charcoal">
          <span>{{ item.description }} — <strong>{{ item.quantity }} {{ item.unit }}</strong></span>
          <div class="flex items-center gap-3">
            <span class="text-slate-teal">{{ (item.quantity * item.unit_price).toFixed(2) }} €</span>
            <button type="button" @click="removeItem(idx)" class="text-timber hover:text-copper">
              <Trash2 class="w-4 h-4" />
            </button>
          </div>
        </li>
      </ul>

      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-sand/40">
        <div class="text-sm space-y-0.5">
          <p class="text-slate-teal">Subtotal c/ margem ({{ marginPct }}%): <span class="text-charcoal font-medium">{{ subtotalWithMargin.toFixed(2) }} €</span></p>
          <p class="text-slate-teal">IVA ({{ ivaPct }}%): <span class="text-charcoal font-medium">{{ ivaAmount.toFixed(2) }} €</span></p>
          <p class="text-base font-bold text-petrol">Total: {{ grandTotal.toFixed(2) }} €</p>
        </div>

        <button
          type="button"
          @click="saveQuote"
          class="bg-copper hover:bg-timber text-white font-bold px-5 py-2.5 rounded-lg text-sm"
        >
          Guardar Orçamento
        </button>
      </div>
    </div>

    <div class="space-y-3">
      <div
        v-for="q in quotes"
        :key="q.id"
        class="bg-white border border-sand/50 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
      >
        <div>
          <div class="flex items-center gap-2">
            <span class="font-semibold text-charcoal">{{ q.title }}</span>
            <span class="text-xs px-2 py-0.5 rounded bg-sand/30 text-petrol font-semibold uppercase">{{ q.status }}</span>
          </div>
          <p class="text-xs text-slate-teal mt-1">
            Cliente: {{ store.clients.find(c => c.id === q.client_id)?.name || 'Sem cliente' }} · {{ q.labor_hours }}h previstas
          </p>
        </div>

        <div class="flex items-center gap-3">
          <span class="font-bold text-petrol">{{ q.total.toFixed(2) }} €</span>
          <button
            v-if="q.status !== 'adjudicado'"
            type="button"
            @click="awardAndCreateProject(q.id)"
            class="inline-flex items-center gap-1 bg-copper hover:bg-timber text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
          >
            <Hammer class="w-3.5 h-3.5" /> Adjudicar e Criar Obra
          </button>
          <button
            type="button"
            @click="store.deleteQuote(q.id)"
            class="text-slate-teal hover:text-copper text-xs font-semibold px-2 py-1.5"
            title="Apagar orçamento"
          >
            Apagar
          </button>
        </div>
      </div>
    </div>
  </div>
</template>