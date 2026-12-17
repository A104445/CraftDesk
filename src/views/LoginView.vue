<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '../lib/supabase'

const router = useRouter()

const email = ref('')
const password = ref('')
const isRegister = ref(false)
const loading = ref(false)
const errorMsg = ref('')
const infoMsg = ref('')

async function handleSubmit() {
  errorMsg.value = ''
  infoMsg.value = ''
  loading.value = true

  try {
    if (isRegister.value) {
      const { error } = await supabase.auth.signUp({
        email: email.value.trim(),
        password: password.value
      })
      if (error) throw error
      infoMsg.value =
        'Conta criada! Se a confirmação por email estiver ativa no Supabase, confirma o email antes de entrar.'
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.value.trim(),
        password: password.value
      })
      if (error) throw error
      router.push('/')
    }
  } catch (err: any) {
    errorMsg.value = err?.message || 'Não foi possível autenticar.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="min-h-screen bg-canvas flex items-center justify-center p-4 text-charcoal">
    <div class="w-full max-w-md bg-white border border-sand/50 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
      <div class="flex items-center gap-2.5">
        <span class="w-3.5 h-3.5 rounded-full bg-copper"></span>
        <span class="text-2xl font-bold text-petrol tracking-tight">CraftDesk</span>
      </div>

      <div>
        <h1 class="text-xl font-bold text-charcoal">
          {{ isRegister ? 'Criar Conta' : 'Entrar na Conta' }}
        </h1>
        <p class="text-sm text-slate-teal mt-1">
          Inicia sessão com a tua conta do Supabase para aceder aos dados do schema craftdesk.
        </p>
      </div>

      <div v-if="errorMsg" class="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
        {{ errorMsg }}
      </div>

      <div v-if="infoMsg" class="p-3 rounded-lg bg-petrol/10 border border-petrol/30 text-petrol text-sm">
        {{ infoMsg }}
      </div>

      <form @submit.prevent="handleSubmit" class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-charcoal mb-1">Email</label>
          <input
            v-model="email"
            type="email"
            required
            autocomplete="email"
            placeholder="nome@exemplo.pt"
            class="w-full bg-canvas border border-sand/60 rounded-lg px-3.5 py-2.5 text-charcoal"
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-charcoal mb-1">Palavra-passe</label>
          <input
            v-model="password"
            type="password"
            required
            minlength="6"
            autocomplete="current-password"
            placeholder="Mínimo 6 caracteres"
            class="w-full bg-canvas border border-sand/60 rounded-lg px-3.5 py-2.5 text-charcoal"
          />
        </div>

        <button
          type="submit"
          :disabled="loading"
          class="w-full bg-copper hover:bg-timber disabled:opacity-60 text-white font-bold py-2.5 rounded-lg transition-colors"
        >
          {{ loading ? 'A entrar...' : isRegister ? 'Registar' : 'Entrar' }}
        </button>
      </form>

      <div class="text-center text-sm text-slate-teal">
        <button
          type="button"
          @click="isRegister = !isRegister; errorMsg = ''; infoMsg = ''"
          class="text-petrol font-medium hover:underline"
        >
          {{ isRegister ? 'Já tens conta? Inicia sessão' : 'Ainda não tens conta? Cria uma aqui' }}
        </button>
      </div>
    </div>
  </div>
</template>