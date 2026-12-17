<script setup lang="ts">
import { ref, computed } from 'vue'
import { useCraftStore } from '../stores/useCraftStore'
import type { Material, MaterialUnit } from '../types/database'
import { Plus, Trash2, Pencil, X, Check, Search } from 'lucide-vue-next'

const store = useCraftStore()

const searchQuery = ref('')
const name = ref('')
const unit = ref<MaterialUnit>('un')
const costPrice = ref(0)
const salePrice = ref(0)

const editingId = ref<string | null>(null)
const editName = ref('')
const editUnit = ref<MaterialUnit>('un')
const editCostPrice = ref(0)
const editSalePrice = ref(0)

const filteredMaterials = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return store.materials
  return store.materials.filter(m => m.name.toLowerCase().includes(q) || m.unit.toLowerCase().includes(q))
})

async function handleAddMaterial() {
  if (!name.value.trim()) return
  await store.addMaterial({
    name: name.value.trim(),
    unit: unit.value,
    cost_price: Number(costPrice.value) || 0,
    sale_price: Number(salePrice.value) || 0
  })
  name.value = ''
  costPrice.value = 0
  salePrice.value = 0
}

function startEdit(m: Material) {
  editingId.value = m.id
  editName.value = m.name
  editUnit.value = m.unit
  editCostPrice.value = Number(m.cost_price)
  editSalePrice.value = Number(m.sale_price)
}

function cancelEdit() {
  editingId.value = null
}

async function saveEdit(id: string) {
  if (!editName.value.trim()) return
  await store.updateMaterial(id, {
    name: editName.value.trim(),
    unit: editUnit.value,
    cost_price: Number(editCostPrice.value) || 0,
    sale_price: Number(editSalePrice.value) || 0
  })
  editingId.value = null
}

async function handleDelete(id: string) {
  await store.deleteMaterial(id)
}
</script>

<template>
  <div class="space-y-6 text-charcoal">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-charcoal">Materiais e Preços</h1>
        <p class="text-sm text-slate-teal">Tabela de referência com preço de compra, venda e unidade</p>
      </div>

      <div class="relative w-full sm:w-64">
        <Search class="w-4 h-4 text-slate-teal absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          v-model="searchQuery"
          placeholder="Pesquisar material..."
          class="w-full bg-white border border-sand/60 rounded-lg pl-9 pr-3 py-2 text-charcoal text-sm"
        />
      </div>
    </div>

    <form @submit.prevent="handleAddMaterial" class="bg-white border border-sand/50 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 shadow-xs">
      <input v-model="name" placeholder="Nome do material..." class="sm:col-span-2 bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm" />
      <select v-model="unit" class="bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm">
        <option value="un">Por unidade (un)</option>
        <option value="m2">Por m²</option>
        <option value="m">Por metro (m)</option>
        <option value="kg">Por quilo (kg)</option>
        <option value="h">Por hora (h)</option>
      </select>
      <input v-model.number="costPrice" type="number" step="0.01" placeholder="Compra (€)" class="bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm" />
      <div class="flex gap-2">
        <input v-model.number="salePrice" type="number" step="0.01" placeholder="Venda (€)" class="w-full bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm" />
        <button type="submit" class="bg-copper hover:bg-timber text-white font-semibold px-3 rounded-lg">
          <Plus class="w-5 h-5" />
        </button>
      </div>
    </form>

    <div class="bg-white border border-sand/50 rounded-xl overflow-x-auto shadow-xs">
      <table class="w-full text-left text-sm">
        <thead class="bg-canvas text-petrol border-b border-sand/50">
          <tr>
            <th class="px-4 py-3 font-semibold">Material / Item</th>
            <th class="px-4 py-3 font-semibold">Unidade</th>
            <th class="px-4 py-3 font-semibold">Preço Compra</th>
            <th class="px-4 py-3 font-semibold">Preço Venda</th>
            <th class="px-4 py-3 font-semibold">Margem</th>
            <th class="px-4 py-3 font-semibold text-right">Ações</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-sand/30 text-charcoal">
          <tr v-for="m in filteredMaterials" :key="m.id" class="hover:bg-canvas/70">
            <td class="px-4 py-3 font-medium">
              <input
                v-if="editingId === m.id"
                v-model="editName"
                class="w-full bg-canvas border border-sand/60 rounded px-2 py-1 text-sm"
              />
              <span v-else>{{ m.name }}</span>
            </td>
            <td class="px-4 py-3 text-slate-teal">
              <select
                v-if="editingId === m.id"
                v-model="editUnit"
                class="bg-canvas border border-sand/60 rounded px-2 py-1 text-sm text-charcoal"
              >
                <option value="un">un</option>
                <option value="m2">m2</option>
                <option value="m">m</option>
                <option value="kg">kg</option>
                <option value="h">h</option>
              </select>
              <span v-else>{{ m.unit }}</span>
            </td>
            <td class="px-4 py-3 text-slate-teal">
              <input
                v-if="editingId === m.id"
                v-model.number="editCostPrice"
                type="number"
                step="0.01"
                class="w-24 bg-canvas border border-sand/60 rounded px-2 py-1 text-sm text-charcoal"
              />
              <span v-else>{{ Number(m.cost_price).toFixed(2) }} €</span>
            </td>
            <td class="px-4 py-3 text-petrol font-semibold">
              <input
                v-if="editingId === m.id"
                v-model.number="editSalePrice"
                type="number"
                step="0.01"
                class="w-24 bg-canvas border border-sand/60 rounded px-2 py-1 text-sm text-charcoal"
              />
              <span v-else>{{ Number(m.sale_price).toFixed(2) }} €</span>
            </td>
            <td class="px-4 py-3 text-copper font-medium">
              {{ (Number(m.sale_price) - Number(m.cost_price)).toFixed(2) }} €
            </td>
            <td class="px-4 py-3 text-right whitespace-nowrap">
              <template v-if="editingId === m.id">
                <button @click="saveEdit(m.id)" class="text-petrol hover:text-charcoal mr-2" title="Guardar">
                  <Check class="w-4 h-4 inline" />
                </button>
                <button @click="cancelEdit" class="text-slate-teal hover:text-copper" title="Cancelar">
                  <X class="w-4 h-4 inline" />
                </button>
              </template>
              <template v-else>
                <button @click="startEdit(m)" class="text-petrol hover:text-copper mr-3" title="Editar">
                  <Pencil class="w-4 h-4 inline" />
                </button>
                <button @click="handleDelete(m.id)" class="text-slate-teal hover:text-copper" title="Eliminar">
                  <Trash2 class="w-4 h-4 inline" />
                </button>
              </template>
            </td>
          </tr>
          <tr v-if="filteredMaterials.length === 0">
            <td colspan="6" class="px-4 py-6 text-center text-slate-teal">
              Sem materiais correspondentes.
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>