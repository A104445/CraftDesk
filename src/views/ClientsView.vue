<script setup lang="ts">
import { ref } from 'vue'
import { useCraftStore } from '../stores/useCraftStore'
import type { Client } from '../types/database'
import { UserPlus } from 'lucide-vue-next'

const store = useCraftStore()

const newName = ref('')
const newPhone = ref('')
const newAddress = ref('')
const newNotes = ref('')
const savingClient = ref(false)

const editingClientId = ref<string | null>(null)
const editClientName = ref('')
const editClientPhone = ref('')
const editClientAddress = ref('')
const editClientNotes = ref('')

async function handleAddClient() {
  if (!newName.value.trim() || savingClient.value) return
  savingClient.value = true
  try {
    await store.addClient({
      name: newName.value.trim(),
      phone: newPhone.value.trim() || undefined,
      address: newAddress.value.trim() || undefined
    })
    newName.value = ''
    newPhone.value = ''
    newAddress.value = ''
    newNotes.value = ''
  } finally {
    savingClient.value = false
  }
}

function startEditClient(client: Client) {
  editingClientId.value = client.id
  editClientName.value = client.name
  editClientPhone.value = client.phone || ''
  editClientAddress.value = client.address || ''
  editClientNotes.value = client.notes || ''
}

function cancelEditClient() {
  editingClientId.value = null
}

async function saveClientEdit(id: string) {
  if (!editClientName.value.trim()) return
  await store.updateClient(id, {
    name: editClientName.value.trim(),
    phone: editClientPhone.value.trim() || null,
    address: editClientAddress.value.trim() || null,
    notes: editClientNotes.value.trim() || null
  })
  editingClientId.value = null
}

async function handleDeleteClient(id: string) {
  await store.deleteClient(id)
}

function countClientProjects(clientId: string) {
  return store.projects.filter(p => p.client_id === clientId).length
}
</script>

<template>
  <div class="space-y-6 text-charcoal">
    <div>
      <h1 class="text-2xl font-bold text-charcoal">Clientes</h1>
      <p class="text-sm text-slate-teal">Gestão de contactos, moradas e notas de clientes e empreiteiros</p>
    </div>

    <!-- Novo Cliente -->
    <form
      @submit.prevent="handleAddClient"
      class="bg-white border border-sand/50 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 shadow-xs"
    >
      <input
        v-model="newName"
        placeholder="Nome / Empresa..."
        class="bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm"
      />
      <input
        v-model="newPhone"
        placeholder="Telefone..."
        class="bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm"
      />
      <input
        v-model="newAddress"
        placeholder="Localidade..."
        class="bg-canvas border border-sand/60 rounded-lg px-3 py-2 text-charcoal text-sm"
      />
      <button
        type="submit"
        :disabled="savingClient"
        class="inline-flex items-center justify-center gap-2 bg-copper hover:bg-timber text-white font-semibold px-4 py-2 rounded-lg text-sm"
      >
        <UserPlus class="w-4 h-4" /> Adicionar Cliente
      </button>
    </form>

    <!-- Lista de Clientes -->
    <div class="bg-white border border-sand/50 rounded-xl p-5 space-y-3 shadow-xs">
      <h2 class="text-lg font-semibold text-charcoal">Clientes Registados</h2>

      <div
        v-for="c in store.clients"
        :key="c.id"
        class="p-3.5 rounded-lg bg-canvas border border-sand/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <template v-if="editingClientId === c.id">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1">
            <input
              v-model="editClientName"
              placeholder="Nome / Empresa"
              class="bg-white border border-sand/60 rounded px-2.5 py-1.5 text-sm text-charcoal"
            />
            <input
              v-model="editClientPhone"
              placeholder="Telefone"
              class="bg-white border border-sand/60 rounded px-2.5 py-1.5 text-sm text-charcoal"
            />
            <input
              v-model="editClientAddress"
              placeholder="Localidade"
              class="bg-white border border-sand/60 rounded px-2.5 py-1.5 text-sm text-charcoal"
            />
            <input
              v-model="editClientNotes"
              placeholder="Notas (ex: fecho mensal, IVA...)"
              class="bg-white border border-sand/60 rounded px-2.5 py-1.5 text-sm text-charcoal"
            />
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button
              type="button"
              @click="saveClientEdit(c.id)"
              class="bg-petrol hover:bg-timber text-white text-xs font-semibold px-3 py-1.5 rounded-lg"
            >
              Guardar
            </button>
            <button
              type="button"
              @click="cancelEditClient"
              class="bg-white border border-sand/60 text-charcoal text-xs font-medium px-3 py-1.5 rounded-lg"
            >
              Cancelar
            </button>
          </div>
        </template>

        <template v-else>
          <div class="space-y-0.5">
            <div class="flex items-center gap-2">
              <p class="font-semibold text-charcoal text-sm">{{ c.name }}</p>
              <span class="text-[11px] px-2 py-0.5 rounded-full bg-sand/30 text-petrol font-semibold">
                {{ countClientProjects(c.id) }} {{ countClientProjects(c.id) === 1 ? 'obra' : 'obras' }}
              </span>
            </div>
            <p class="text-xs text-slate-teal">
              {{ c.phone || 'Sem telefone' }} · {{ c.address || 'Sem localidade' }}
            </p>
            <p v-if="c.notes" class="text-xs text-timber pt-0.5">{{ c.notes }}</p>
          </div>

          <div class="flex items-center gap-3 shrink-0">
            <button
              type="button"
              @click="startEditClient(c)"
              class="text-petrol hover:text-copper text-xs font-semibold"
            >
              Editar
            </button>
            <button
              type="button"
              @click="handleDeleteClient(c.id)"
              class="text-slate-teal hover:text-copper text-xs font-semibold"
            >
              Apagar
            </button>
          </div>
        </template>
      </div>

      <p v-if="store.clients.length === 0" class="text-sm text-slate-teal">
        Ainda não há clientes registados.
      </p>
    </div>
  </div>
</template>