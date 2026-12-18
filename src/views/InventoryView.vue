<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import * as XLSX from 'xlsx'
import { useCraftStore } from '../stores/useCraftStore'
import type { MaterialUnit } from '../types/database'
import {
  PackagePlus,
  RefreshCw,
  AlertTriangle,
  Search,
  History,
  FileSpreadsheet,
  Upload,
  Download,
  X,
  Trash2,
  CheckCircle2
} from 'lucide-vue-next'

interface ImportPreviewRow {
  tempId: string
  name: string
  unit: MaterialUnit
  cost_price: number
  sale_price: number
  stock_qty: number
  min_stock_qty: number
}

const store = useCraftStore()

const search = ref('')
const saving = ref(false)

// Novo material
const newName = ref('')
const newUnit = ref<MaterialUnit>('un')
const newCost = ref(0)
const newSale = ref(0)
const newStock = ref(0)
const newMinStock = ref(0)

// Reposição de stock
const restockMaterialId = ref('')
const restockQty = ref(1)
const restockCost = ref<number | undefined>(undefined)
const restockNotes = ref('')

// Ajuste inline
const editingId = ref<string | null>(null)
const editStockQty = ref(0)
const editMinStockQty = ref(0)

// Importação Excel
const fileInputRef = ref<HTMLInputElement | null>(null)
const showImportModal = ref(false)
const importRows = ref<ImportPreviewRow[]>([])
const importError = ref('')
const importing = ref(false)
const importSuccessMsg = ref('')

watch(
  () => store.materials,
  (list) => {
    if (!restockMaterialId.value && list.length > 0) {
      restockMaterialId.value = list[0].id
    }
  },
  { immediate: true }
)

const filteredMaterials = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return store.materials
  return store.materials.filter(
    m => m.name.toLowerCase().includes(q) || m.unit.toLowerCase().includes(q)
  )
})

const totalStockCost = computed(() =>
  store.materials.reduce(
    (acc, m) => acc + Math.max(0, Number(m.stock_qty || 0)) * Number(m.cost_price || 0),
    0
  )
)

const lowStockCount = computed(
  () => store.materials.filter(m => Number(m.stock_qty || 0) <= Number(m.min_stock_qty || 0)).length
)

const validImportRowsCount = computed(
  () => importRows.value.filter(r => r.name.trim().length > 0).length
)

function normalizeHeader(value: string): string {
  return value
    .toString()
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function normalizeUnit(raw: unknown): MaterialUnit {
  const val = String(raw ?? 'un')
    .trim()
    .toLowerCase()
    .replace('²', '2')
  if (val === 'm2' || val === 'metro2' || val === 'metro quadrado') return 'm2'
  if (val === 'm' || val === 'metro' || val === 'ml') return 'm'
  if (val === 'kg' || val === 'quilo' || val === 'kilo') return 'kg'
  if (val === 'h' || val === 'hora' || val === 'hr') return 'h'
  return 'un'
}

function parseNumber(raw: unknown): number {
  if (typeof raw === 'number' && !Number.isNaN(raw)) return raw
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[€\s]/g, '')
    .replace(',', '.')
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : 0
}

function getField(row: Record<string, unknown>, aliases: string[]): unknown {
  for (const [key, val] of Object.entries(row)) {
    const norm = normalizeHeader(key)
    if (aliases.includes(norm)) return val
  }
  return undefined
}

function downloadExcelTemplate() {
  const sampleData = [
    {
      Nome: 'Placa MDF Hidrófugo 19mm',
      Unidade: 'un',
      Compra: 38.0,
      Venda: 55.0,
      Stock: 10,
      Minimo: 3
    },
    {
      Nome: 'Orla PVC 22mm',
      Unidade: 'm',
      Compra: 0.45,
      Venda: 1.1,
      Stock: 100,
      Minimo: 20
    },
    {
      Nome: 'Dobradiça Amortecedor',
      Unidade: 'un',
      Compra: 2.8,
      Venda: 4.5,
      Stock: 50,
      Minimo: 10
    }
  ]

  const worksheet = XLSX.utils.json_to_sheet(sampleData)
  worksheet['!cols'] = [
    { wch: 30 },
    { wch: 10 },
    { wch: 12 },
    { wch: 12 },
    { wch: 10 },
    { wch: 10 }
  ]
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Materiais')
  XLSX.writeFile(workbook, 'modelo_inventario_craftdesk.xlsx')
}

function triggerFileInput() {
  importError.value = ''
  fileInputRef.value?.click()
}

async function readWorkbookFromFile(file: File): Promise<XLSX.WorkBook> {
  const isCsv = file.name.toLowerCase().endsWith('.csv')
  const buffer = await file.arrayBuffer()

  if (isCsv) {
    let text = new TextDecoder('utf-8').decode(buffer)
    if (text.includes('\uFFFD')) {
      text = new TextDecoder('windows-1252').decode(buffer)
    }
    return XLSX.read(text, { type: 'string' })
  }

  return XLSX.read(buffer, { type: 'array', codepage: 65001 })
}

async function handleExcelFile(event: Event) {
  importError.value = ''
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) return

  try {
    const buffer = await file.arrayBuffer()
    const workbook = await readWorkbookFromFile(file)
    const firstSheetName = workbook.SheetNames[0]
    if (!firstSheetName) {
      importError.value = 'O ficheiro Excel não tem folhas.'
      return
    }

    const sheet = workbook.Sheets[firstSheetName]
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' })

    if (!rawRows.length) {
      importError.value = 'A primeira folha do ficheiro está vazia.'
      return
    }

    const parsed: ImportPreviewRow[] = rawRows.map((row) => ({
      tempId: crypto.randomUUID(),
      name: String(
        getField(row, ['nome', 'material', 'descricao', 'item', 'artigo', 'name']) ?? ''
      ).trim(),
      unit: normalizeUnit(getField(row, ['unidade', 'un', 'unit'])),
      cost_price: parseNumber(
        getField(row, ['compra', 'custo', 'preco compra', 'preco de compra', 'cost_price', 'cost'])
      ),
      sale_price: parseNumber(
        getField(row, ['venda', 'preco venda', 'preco de venda', 'sale_price', 'price', 'preco'])
      ),
      stock_qty: parseNumber(
        getField(row, ['stock', 'quantidade', 'qtd', 'stock inicial', 'stock_qty', 'qty'])
      ),
      min_stock_qty: parseNumber(
        getField(row, ['minimo', 'stock minimo', 'alerta', 'alerta min', 'min_stock_qty', 'min'])
      )
    }))

    importRows.value = parsed
    showImportModal.value = true
  } catch (err) {
    console.error('Erro ao ler Excel:', err)
    importError.value = 'Não foi possível ler o ficheiro. Verifica se é um .xlsx, .xls ou .csv válido.'
  } finally {
    target.value = ''
  }
}

function addEmptyPreviewRow() {
  importRows.value.push({
    tempId: crypto.randomUUID(),
    name: '',
    unit: 'un',
    cost_price: 0,
    sale_price: 0,
    stock_qty: 0,
    min_stock_qty: 0
  })
}

function removePreviewRow(tempId: string) {
  importRows.value = importRows.value.filter(r => r.tempId !== tempId)
}

function closeImportModal() {
  if (importing.value) return
  showImportModal.value = false
  importRows.value = []
}

async function confirmImport() {
  const validRows = importRows.value.filter(r => r.name.trim().length > 0)
  if (!validRows.length || importing.value) return

  importing.value = true
  importError.value = ''
  try {
    for (const row of validRows) {
      await store.addMaterial({
        name: row.name.trim(),
        unit: row.unit,
        cost_price: Number(row.cost_price) || 0,
        sale_price: Number(row.sale_price) || 0,
        stock_qty: Number(row.stock_qty) || 0,
        min_stock_qty: Number(row.min_stock_qty) || 0
      })
    }
    importSuccessMsg.value = `${validRows.length} ${validRows.length === 1 ? 'material importado' : 'materiais importados'} com sucesso.`
    setTimeout(() => (importSuccessMsg.value = ''), 4000)
    showImportModal.value = false
    importRows.value = []
  } catch (err) {
    console.error('Erro ao importar materiais:', err)
    importError.value = 'Ocorreu um erro ao gravar alguns materiais na base de dados.'
  } finally {
    importing.value = false
  }
}

async function handleCreateMaterial() {
  if (!newName.value.trim() || saving.value) return
  saving.value = true
  try {
    await store.addMaterial({
      name: newName.value.trim(),
      unit: newUnit.value,
      cost_price: Number(newCost.value) || 0,
      sale_price: Number(newSale.value) || 0,
      stock_qty: Number(newStock.value) || 0,
      min_stock_qty: Number(newMinStock.value) || 0
    })
    newName.value = ''
    newCost.value = 0
    newSale.value = 0
    newStock.value = 0
    newMinStock.value = 0
  } finally {
    saving.value = false
  }
}

async function handleRestock() {
  if (!restockMaterialId.value || restockQty.value <= 0 || saving.value) return
  saving.value = true
  try {
    await store.restockMaterial({
      material_id: restockMaterialId.value,
      quantity: Number(restockQty.value),
      unit_cost: restockCost.value,
      notes: restockNotes.value
    })
    restockQty.value = 1
    restockCost.value = undefined
    restockNotes.value = ''
  } finally {
    saving.value = false
  }
}

function startEditStock(id: string, stock: number, minStock: number) {
  editingId.value = id
  editStockQty.value = Number(stock || 0)
  editMinStockQty.value = Number(minStock || 0)
}

async function saveStockEdit(id: string) {
  await store.setMaterialStock(id, editStockQty.value, 'Ajuste direto no inventário')
  const mat = store.materials.find(m => m.id === id)
  if (mat) {
    await store.updateMaterial(id, {
      name: mat.name,
      unit: mat.unit,
      cost_price: mat.cost_price,
      sale_price: mat.sale_price,
      min_stock_qty: Number(editMinStockQty.value) || 0
    })
  }
  editingId.value = null
}

async function handleDeleteMaterial(id: string, name: string) {
  const confirmed = window.confirm(`Apagar "${name}" do inventário e da tabela de preços?`)
  if (!confirmed) return
  await store.deleteMaterial(id)
  if (restockMaterialId.value === id) {
    restockMaterialId.value = store.materials[0]?.id || ''
  }
}

function materialName(id: string) {
  return store.materials.find(m => m.id === id)?.name || 'Material'
}

function projectName(id: string | null) {
  if (!id) return null
  return store.projects.find(p => p.id === id)?.name || 'Obra'
}
</script>

<template>
  <div class="space-y-6 text-charcoal">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-charcoal">Inventário</h1>
        <p class="text-sm text-slate-teal">
          Stock atual, reposições de compra e descontos automáticos dos apontamentos de obra
        </p>
      </div>

      <div class="relative w-full sm:w-64">
        <Search class="w-4 h-4 text-slate-teal absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          v-model="search"
          placeholder="Filtrar inventário..."
          class="w-full bg-white border border-sand/60 rounded-lg pl-9 pr-3 py-2 text-sm text-charcoal"
        />
      </div>
    </div>

    <div
      v-if="importSuccessMsg"
      class="flex items-center gap-2 p-3 rounded-lg bg-petrol/15 border border-petrol/40 text-petrol text-sm font-medium"
    >
      <CheckCircle2 class="w-5 h-5" />
      {{ importSuccessMsg }}
    </div>

    <div
      v-if="importError && !showImportModal"
      class="flex items-center gap-2 p-3 rounded-lg bg-copper/15 border border-copper/40 text-copper text-sm font-medium"
    >
      <AlertTriangle class="w-5 h-5" />
      {{ importError }}
    </div>

    <!-- KPIs -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="bg-white border border-sand/50 rounded-xl p-4 shadow-xs">
        <span class="text-xs text-slate-teal font-medium">Valor em Stock (a custo)</span>
        <p class="text-2xl font-bold text-petrol mt-1">{{ totalStockCost.toFixed(2) }} €</p>
      </div>
      <div class="bg-white border border-sand/50 rounded-xl p-4 shadow-xs">
        <span class="text-xs text-slate-teal font-medium">Artigos em Alerta / Baixo Stock</span>
        <p class="text-2xl font-bold text-copper mt-1">{{ lowStockCount }}</p>
      </div>
      <div class="bg-white border border-sand/50 rounded-xl p-4 shadow-xs">
        <span class="text-xs text-slate-teal font-medium">Movimentos Registados</span>
        <p class="text-2xl font-bold text-charcoal mt-1">{{ store.stockMovements.length }}</p>
      </div>
    </div>

    <!-- Importar Materiais via Excel -->
    <div class="bg-white border border-sand/50 rounded-xl p-5 space-y-4 shadow-xs">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex items-center gap-2 text-petrol font-semibold">
          <FileSpreadsheet class="w-5 h-5" />
          <h2>Importar Materiais via Excel (.xlsx / .csv)</h2>
        </div>

        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            @click="downloadExcelTemplate"
            class="inline-flex items-center gap-2 bg-canvas hover:bg-sand/30 border border-sand/60 text-charcoal text-xs font-semibold px-3.5 py-2 rounded-lg"
          >
            <Download class="w-4 h-4 text-petrol" />
            Descarregar Modelo Excel
          </button>

          <input
            ref="fileInputRef"
            type="file"
            accept=".xlsx,.xls,.csv"
            class="hidden"
            @change="handleExcelFile"
          />
          <button
            type="button"
            @click="triggerFileInput"
            class="inline-flex items-center gap-2 bg-petrol hover:bg-timber text-white text-xs font-semibold px-4 py-2 rounded-lg"
          >
            <Upload class="w-4 h-4" />
            Carregar Excel
          </button>
        </div>
      </div>

      <div class="bg-canvas border border-sand/40 rounded-lg p-3.5 text-xs text-slate-teal space-y-2">
        <p class="font-semibold text-charcoal">Como deve estar organizado o ficheiro Excel (1.ª linha = cabeçalhos):</p>
        <div class="overflow-x-auto">
          <table class="w-full text-left border border-sand/40 bg-white rounded">
            <thead class="bg-sand/20 text-petrol">
              <tr>
                <th class="px-2.5 py-1.5 font-semibold">Nome</th>
                <th class="px-2.5 py-1.5 font-semibold">Unidade</th>
                <th class="px-2.5 py-1.5 font-semibold">Compra</th>
                <th class="px-2.5 py-1.5 font-semibold">Venda</th>
                <th class="px-2.5 py-1.5 font-semibold">Stock</th>
                <th class="px-2.5 py-1.5 font-semibold">Minimo</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-sand/30 text-charcoal">
              <tr>
                <td class="px-2.5 py-1">Placa MDF 19mm</td>
                <td class="px-2.5 py-1">un</td>
                <td class="px-2.5 py-1">38.00</td>
                <td class="px-2.5 py-1">55.00</td>
                <td class="px-2.5 py-1">10</td>
                <td class="px-2.5 py-1">3</td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul class="list-disc pl-4 space-y-0.5">
          <li><strong>Unidade:</strong> usa <code>un</code>, <code>m2</code>, <code>m</code>, <code>kg</code> ou <code>h</code> (se vier em branco ou diferente, assume <code>un</code>).</li>
          <li><strong>Valores numéricos:</strong> podes usar vírgula ou ponto (ex.: <code>38,50</code> ou <code>38.50</code>).</li>
          <li>Antes de gravar, abre-se uma <strong>janela de pré-visualização</strong> onde podes corrigir qualquer linha ou remover itens.</li>
        </ul>
      </div>
    </div>

    <!-- Reposição de Stock + Novo Material -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <form
        @submit.prevent="handleRestock"
        class="bg-white border border-sand/50 rounded-xl p-5 space-y-3 shadow-xs"
      >
        <div class="flex items-center gap-2 text-petrol font-semibold">
          <RefreshCw class="w-4 h-4" />
          <h2>Repor Stock (Compra a Fornecedor)</h2>
        </div>

        <select
          v-model="restockMaterialId"
          class="w-full bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-sm text-charcoal"
        >
          <option v-for="m in store.materials" :key="m.id" :value="m.id">
            {{ m.name }} (atual: {{ Number(m.stock_qty || 0) }} {{ m.unit }})
          </option>
        </select>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs text-slate-teal mb-1">Quantidade a somar</label>
            <input
              v-model.number="restockQty"
              type="number"
              step="0.1"
              min="0.1"
              class="w-full bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-sm text-charcoal"
            />
          </div>
          <div>
            <label class="block text-xs text-slate-teal mb-1">Novo custo unitário (€, opcional)</label>
            <input
              v-model.number="restockCost"
              type="number"
              step="0.01"
              min="0"
              placeholder="Manter atual"
              class="w-full bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-sm text-charcoal"
            />
          </div>
        </div>

        <input
          v-model="restockNotes"
          placeholder="Nota (ex: fatura fornecedor, lote...)"
          class="w-full bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-sm text-charcoal"
        />

        <button
          type="submit"
          :disabled="saving || !restockMaterialId"
          class="w-full bg-petrol hover:bg-timber text-white font-semibold py-2.5 rounded-lg text-sm"
        >
          Registar Reposição
        </button>
      </form>

      <form
        @submit.prevent="handleCreateMaterial"
        class="bg-white border border-sand/50 rounded-xl p-5 space-y-3 shadow-xs"
      >
        <div class="flex items-center gap-2 text-copper font-semibold">
          <PackagePlus class="w-4 h-4" />
          <h2>Novo Material no Inventário</h2>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            v-model="newName"
            placeholder="Nome do material..."
            class="sm:col-span-2 bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-sm text-charcoal"
          />
          <select
            v-model="newUnit"
            class="bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-sm text-charcoal"
          >
            <option value="un">un</option>
            <option value="m2">m2</option>
            <option value="m">m</option>
            <option value="kg">kg</option>
            <option value="h">h</option>
          </select>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label class="block text-xs text-slate-teal mb-1">Compra (€)</label>
            <input v-model.number="newCost" type="number" step="0.01" class="w-full bg-canvas border border-sand/60 rounded-lg px-2.5 py-2 text-sm" />
          </div>
          <div>
            <label class="block text-xs text-slate-teal mb-1">Venda (€)</label>
            <input v-model.number="newSale" type="number" step="0.01" class="w-full bg-canvas border border-sand/60 rounded-lg px-2.5 py-2 text-sm" />
          </div>
          <div>
            <label class="block text-xs text-slate-teal mb-1">Stock inicial</label>
            <input v-model.number="newStock" type="number" step="0.1" class="w-full bg-canvas border border-sand/60 rounded-lg px-2.5 py-2 text-sm" />
          </div>
          <div>
            <label class="block text-xs text-slate-teal mb-1">Alerta mín.</label>
            <input v-model.number="newMinStock" type="number" step="0.1" class="w-full bg-canvas border border-sand/60 rounded-lg px-2.5 py-2 text-sm" />
          </div>
        </div>

        <button
          type="submit"
          :disabled="saving"
          class="w-full bg-copper hover:bg-timber text-white font-semibold py-2.5 rounded-lg text-sm"
        >
          Adicionar ao Inventário
        </button>
      </form>
    </div>

    <!-- Tabela de Stock -->
    <div class="bg-white border border-sand/50 rounded-xl overflow-x-auto shadow-xs">
      <table class="w-full text-left text-sm">
        <thead class="bg-canvas text-petrol border-b border-sand/50">
          <tr>
            <th class="px-4 py-3 font-semibold">Material</th>
            <th class="px-4 py-3 font-semibold text-right">Qtd. em Stock</th>
            <th class="px-4 py-3 font-semibold text-right">Mínimo</th>
            <th class="px-4 py-3 font-semibold text-right">Compra / Venda</th>
            <th class="px-4 py-3 font-semibold text-right">Ações</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-sand/30">
          <tr v-for="m in filteredMaterials" :key="m.id" class="hover:bg-canvas/60">
            <td class="px-4 py-3 font-medium">
              <div class="flex items-center gap-2">
                <span>{{ m.name }}</span>
                <span
                  v-if="Number(m.stock_qty || 0) <= Number(m.min_stock_qty || 0)"
                  class="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-copper/15 text-copper font-semibold"
                >
                  <AlertTriangle class="w-3 h-3" /> Baixo
                </span>
              </div>
            </td>
            <td class="px-4 py-3 text-right font-semibold">
              <input
                v-if="editingId === m.id"
                v-model.number="editStockQty"
                type="number"
                step="0.1"
                class="w-24 bg-canvas border border-sand/60 rounded px-2 py-1 text-right text-sm"
              />
              <span
                v-else
                :class="Number(m.stock_qty || 0) < 0 ? 'text-copper' : 'text-petrol'"
              >
                {{ Number(m.stock_qty || 0) }} {{ m.unit }}
              </span>
            </td>
            <td class="px-4 py-3 text-right text-slate-teal">
              <input
                v-if="editingId === m.id"
                v-model.number="editMinStockQty"
                type="number"
                step="0.1"
                class="w-20 bg-canvas border border-sand/60 rounded px-2 py-1 text-right text-sm"
              />
              <span v-else>{{ Number(m.min_stock_qty || 0) }} {{ m.unit }}</span>
            </td>
            <td class="px-4 py-3 text-right text-slate-teal">
              {{ Number(m.cost_price).toFixed(2) }} € /
              <strong class="text-charcoal">{{ Number(m.sale_price).toFixed(2) }} €</strong>
            </td>
            <td class="px-4 py-3 text-right whitespace-nowrap">
              <template v-if="editingId === m.id">
                <button
                  type="button"
                  @click="saveStockEdit(m.id)"
                  class="text-petrol font-semibold text-xs mr-2"
                >
                  Guardar
                </button>
                <button
                  type="button"
                  @click="editingId = null"
                  class="text-slate-teal text-xs"
                >
                  Cancelar
                </button>
              </template>
              <template v-else>
                <button
                  type="button"
                  @click="startEditStock(m.id, m.stock_qty, m.min_stock_qty)"
                  class="text-petrol hover:text-copper text-xs font-semibold mr-3"
                >
                  Ajustar Qtd.
                </button>
                <button
                  type="button"
                  @click="handleDeleteMaterial(m.id, m.name)"
                  class="text-slate-teal hover:text-copper inline-flex items-center gap-1 text-xs font-semibold"
                  title="Apagar material"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                  Apagar
                </button>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Histórico de Movimentos -->
    <div class="bg-white border border-sand/50 rounded-xl p-5 space-y-3 shadow-xs">
      <div class="flex items-center gap-2 text-charcoal font-semibold">
        <History class="w-4 h-4 text-petrol" />
        <h2>Últimos Movimentos de Stock</h2>
      </div>

      <div class="space-y-2">
        <div
          v-for="mov in store.stockMovements.slice(0, 15)"
          :key="mov.id"
          class="p-3 rounded-lg bg-canvas border border-sand/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
        >
          <div>
            <span class="font-semibold text-charcoal">{{ materialName(mov.material_id) }}</span>
            <span class="text-xs text-slate-teal ml-2">
              {{
                mov.movement_type === 'reposicao'
                  ? 'Reposição'
                  : mov.movement_type === 'consumo_obra'
                    ? `Obra: ${projectName(mov.project_id) || 'Diário'}`
                    : 'Ajuste'
              }}
            </span>
            <p v-if="mov.notes" class="text-xs text-slate-teal">{{ mov.notes }}</p>
          </div>
          <span
            class="font-bold whitespace-nowrap"
            :class="Number(mov.quantity_delta) >= 0 ? 'text-petrol' : 'text-copper'"
          >
            {{ Number(mov.quantity_delta) >= 0 ? '+' : '' }}{{ Number(mov.quantity_delta) }}
          </span>
        </div>

        <p v-if="store.stockMovements.length === 0" class="text-sm text-slate-teal">
          Ainda não há movimentos de stock registados.
        </p>
      </div>
    </div>

    <!-- Modal de Pré-visualização da Importação Excel -->
    <div
      v-if="showImportModal"
      class="fixed inset-0 z-50 bg-charcoal/50 flex items-center justify-center p-4"
    >
      <div class="bg-white border border-sand/60 rounded-2xl w-full max-w-5xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        <div class="px-5 py-4 border-b border-sand/40 flex items-center justify-between bg-canvas/60">
          <div>
            <h2 class="text-lg font-bold text-charcoal">Pré-visualização da Importação Excel</h2>
            <p class="text-xs text-slate-teal">
              Confere e edita qualquer campo antes de gravar no inventário.
              Linhas válidas: <strong class="text-petrol">{{ validImportRowsCount }}</strong> / {{ importRows.length }}
            </p>
          </div>
          <button
            type="button"
            @click="closeImportModal"
            class="text-slate-teal hover:text-charcoal p-1 rounded-lg"
          >
            <X class="w-5 h-5" />
          </button>
        </div>

        <div
          v-if="importError"
          class="mx-5 mt-3 p-3 rounded-lg bg-copper/15 border border-copper/40 text-copper text-xs font-medium"
        >
          {{ importError }}
        </div>

        <div class="flex-1 overflow-auto p-5">
          <table class="w-full text-left text-sm min-w-[700px]">
            <thead class="bg-canvas text-petrol border-b border-sand/50 text-xs">
              <tr>
                <th class="px-2 py-2 font-semibold">Nome</th>
                <th class="px-2 py-2 font-semibold w-24">Unidade</th>
                <th class="px-2 py-2 font-semibold w-28">Compra (€)</th>
                <th class="px-2 py-2 font-semibold w-28">Venda (€)</th>
                <th class="px-2 py-2 font-semibold w-24">Stock</th>
                <th class="px-2 py-2 font-semibold w-24">Mínimo</th>
                <th class="px-2 py-2 font-semibold w-12 text-center"></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-sand/30">
              <tr
                v-for="row in importRows"
                :key="row.tempId"
                :class="!row.name.trim() ? 'bg-copper/10' : ''"
              >
                <td class="px-2 py-2">
                  <input
                    v-model="row.name"
                    placeholder="Nome obrigatório..."
                    class="w-full bg-canvas border rounded px-2 py-1.5 text-sm text-charcoal"
                    :class="!row.name.trim() ? 'border-copper' : 'border-sand/60'"
                  />
                </td>
                <td class="px-2 py-2">
                  <select
                    v-model="row.unit"
                    class="w-full bg-canvas border border-sand/60 rounded px-2 py-1.5 text-sm text-charcoal"
                  >
                    <option value="un">un</option>
                    <option value="m2">m2</option>
                    <option value="m">m</option>
                    <option value="kg">kg</option>
                    <option value="h">h</option>
                  </select>
                </td>
                <td class="px-2 py-2">
                  <input
                    v-model.number="row.cost_price"
                    type="number"
                    step="0.01"
                    min="0"
                    class="w-full bg-canvas border border-sand/60 rounded px-2 py-1.5 text-sm text-charcoal text-right"
                  />
                </td>
                <td class="px-2 py-2">
                  <input
                    v-model.number="row.sale_price"
                    type="number"
                    step="0.01"
                    min="0"
                    class="w-full bg-canvas border border-sand/60 rounded px-2 py-1.5 text-sm text-charcoal text-right"
                  />
                </td>
                <td class="px-2 py-2">
                  <input
                    v-model.number="row.stock_qty"
                    type="number"
                    step="0.1"
                    min="0"
                    class="w-full bg-canvas border border-sand/60 rounded px-2 py-1.5 text-sm text-charcoal text-right"
                  />
                </td>
                <td class="px-2 py-2">
                  <input
                    v-model.number="row.min_stock_qty"
                    type="number"
                    step="0.1"
                    min="0"
                    class="w-full bg-canvas border border-sand/60 rounded px-2 py-1.5 text-sm text-charcoal text-right"
                  />
                </td>
                <td class="px-2 py-2 text-center">
                  <button
                    type="button"
                    @click="removePreviewRow(row.tempId)"
                    class="text-slate-teal hover:text-copper p-1"
                    title="Remover linha"
                  >
                    <Trash2 class="w-4 h-4" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>

          <button
            type="button"
            @click="addEmptyPreviewRow"
            class="mt-3 text-xs font-semibold text-petrol hover:text-copper"
          >
            + Adicionar linha manualmente
          </button>
        </div>

        <div class="px-5 py-4 border-t border-sand/40 flex flex-col sm:flex-row sm:items-center justify-end gap-2 bg-canvas/40">
          <button
            type="button"
            :disabled="importing"
            @click="closeImportModal"
            class="px-4 py-2 rounded-lg border border-sand/60 bg-white text-charcoal text-sm font-medium hover:bg-canvas"
          >
            Cancelar
          </button>
          <button
            type="button"
            :disabled="importing || validImportRowsCount === 0"
            @click="confirmImport"
            class="px-5 py-2 rounded-lg bg-copper hover:bg-timber disabled:opacity-60 text-white text-sm font-semibold"
          >
            {{
              importing
                ? 'A importar...'
                : `Confirmar e Importar (${validImportRowsCount})`
            }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>