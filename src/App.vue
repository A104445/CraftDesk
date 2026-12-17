<script setup lang="ts">
import { onMounted } from 'vue'
import { useRoute } from 'vue-router'
import AppShell from './components/layout/AppShell.vue'
import { useCraftStore } from './stores/useCraftStore'
import { supabase } from './lib/supabase'

const route = useRoute()
const store = useCraftStore()

onMounted(async () => {
  const { data } = await supabase.auth.getSession()
  if (data.session) {
    await store.fetchAll()
  }

  supabase.auth.onAuthStateChange((_event, session) => {
    if (session) {
      store.fetchAll()
    } else {
      store.clients = []
      store.materials = []
      store.projects = []
      store.dailyLogs = []
      store.quotes = []
    }
  })
})
</script>

<template>
  <router-view v-if="route.meta.public" />
  <AppShell v-else>
    <router-view />
  </AppShell>
</template>