export type MaterialUnit = 'un' | 'm2' | 'm' | 'kg' | 'h'
export type ProjectBillingType = 'orcamento_fechado' | 'administracao_direta'
export type ProjectStatus = 'ativa' | 'concluida' | 'faturada'
export type QuoteStatus = 'rascunho' | 'enviado' | 'adjudicado' | 'recusado'
export type StockMovementType = 'reposicao' | 'consumo_obra' | 'ajuste'

export interface Client {
  id: string
  user_id?: string
  name: string
  phone: string | null
  email: string | null
  nif: string | null
  address: string | null
  notes: string | null
  created_at: string
}

export interface Material {
  id: string
  user_id?: string
  name: string
  unit: MaterialUnit
  cost_price: number
  sale_price: number
  stock_qty: number
  min_stock_qty: number
  created_at: string
}

export interface Project {
  id: string
  user_id?: string
  client_id: string | null
  quote_id: string | null
  name: string
  location: string | null
  billing_type: ProjectBillingType
  status: ProjectStatus
  notes: string | null
  created_at: string
}

export interface DailyLogMaterial {
  material_id: string
  name: string
  unit: string
  quantity: number
  unit_price: number
}

export interface DailyLog {
  id: string
  user_id?: string
  project_id: string
  log_date: string
  workers_count: number
  hours_worked: number
  hourly_cost_snapshot: number
  hourly_rate_snapshot: number
  tasks_description: string | null
  notes: string | null
  created_at: string
  materials_used: DailyLogMaterial[]
}

export interface StockMovement {
  id: string
  material_id: string
  project_id: string | null
  daily_log_id: string | null
  movement_type: StockMovementType
  quantity_delta: number
  unit_cost_snapshot: number | null
  notes: string | null
  created_at: string
}