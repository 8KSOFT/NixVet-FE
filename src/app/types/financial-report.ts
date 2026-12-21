export type FinancialEntryStatus = 'suggested' | 'confirmed' | 'cancelled';

export interface FinancialEntry {
  id: string;
  entry_date: string;
  type: string;
  category: string;
  payment_source: string;
  payment_method: string;
  status: FinancialEntryStatus;
  base_amount: number | null;
  gross_amount: number;
  net_amount: number;
  fee_amount: number;
  discount_amount: number;
  reference_type: string | null;
  description: string | null;
}

/** Resumo do período para os cards de destaque da tela de Lançamentos. */
export interface FinancialEntriesSummary {
  revenue: number;
  revenue_diff_pct: number | null;
  expense: number;
  expense_diff_pct: number | null;
  result: number;
  result_diff_pct: number | null;
  pending_count: number;
  pending_amount: number;
}

export interface PaymentOption {
  method: string;
  fee_percentage: number;
  settlement_days: number;
  modality: 'a_vista' | 'a_prazo';
  client_pays: number;
  fee_amount: number;
  clinic_receives: number;
}

export interface DRE {
  gross_revenue: number;
  deductions: number;
  net_revenue: number;
  cmv: number;
  gross_profit: number;
  gross_margin_pct: number;
  opex: number;
  ebitda: number;
  ebitda_margin_pct: number;
  operational_costs: number;
  breakdown: {
    by_category: Record<string, number>;
    by_payment_source: { particular: number; health_plan: number };
    by_payment_method: Record<string, number>;
    cmv_by_category?: Record<string, number>;
    opex_by_category?: Record<string, number>;
  };
}

/** Lista paginada de lançamentos. */
export interface FinancialEntriesPage {
  rows: FinancialEntry[];
  count: number;
  limit: number;
  offset: number;
}

export interface FinancialEntriesFilters {
  status: FinancialEntryStatus;
  from?: string;
  to?: string;
  type?: string;
  category?: string;
  search?: string;
  limit?: number;
  offset?: number;
}

export interface CreateFinancialEntryPayload {
  entry_date: string;
  type: 'revenue' | 'cost' | 'expense';
  category: string;
  payment_source: 'particular' | 'health_plan';
  payment_method: string;
  gross_amount: number;
  discount_amount: number;
  net_amount: number;
  fee_amount: number;
  description: string;
  status: FinancialEntryStatus;
}

/** KPIs gerenciais do período. */
export interface FinancialKPIs {
  ticket_medio: number;
  total_atendimentos: number;
  margem_bruta_pct: number;
  ebitda_margin_pct: number | null;
  crescimento_mom_pct: number | null;
  receita_particular: number;
  receita_plano: number;
  pct_particular: number;
  pct_plano: number;
  mix_pagamento: Record<string, number>;
  metodo_principal: string | null;
}

/** Linha do DRE comparativo (período atual vs anterior). */
export interface DREDiff {
  current: number;
  previous: number;
  diff_amount: number;
  diff_pct: number | null;
}

export interface DREComparison {
  period: string;
  prev_period: string;
  gross_revenue: DREDiff;
  deductions: DREDiff;
  net_revenue: DREDiff;
  cmv: DREDiff;
  gross_profit: DREDiff;
  opex: DREDiff;
  ebitda: DREDiff;
}

export type DRECompareMode = 'none' | 'prev_month' | 'prev_year';

/** Fluxo de caixa projetado. */
export interface CashFlowDay {
  date: string;
  inflow: number;
  outflow: number;
  net: number;
  cumulative_balance: number;
}

export interface CashFlow {
  days: CashFlowDay[];
  summary: {
    total_inflows: number;
    total_outflows: number;
    final_balance: number;
    negative_days: number;
    first_negative_day: string | null;
  };
}

export interface MonthlyDRE extends DRE {
  period: string;
}

export interface PaymentMethodCostData {
  volume: number;
  fee_total: number;
}

export interface RevenueSummary {
  gross_revenue: number;
  total_cost: number;
  net_revenue: number;
  margin_pct: number;
}

export interface RevenuePeriodItem {
  date: string;
  gross: number;
  net: number;
}

export interface RevenueLineItem {
  description: string | null;
  item_type: string;
  quantity: number;
  charged_amount: number;
  cost_amount: number;
  net_amount: number;
  payment_source: 'particular' | 'health_plan';
  health_plan_name: string | null;
}

export interface RevenueAnalysis {
  summary: RevenueSummary;
  by_period: RevenuePeriodItem[];
  items: RevenueLineItem[];
}

export interface PaymentSetting {
  id: string;
  method: string;
  fee_percentage: number;
  settlement_days: number;
  active: boolean;
}

export interface PaymentSettingPayload {
  fee_percentage: number;
  settlement_days: number;
}

/** Gasto de um tutor na clínica (receita confirmada ligada a ele). */
export interface TutorSpending {
  tutor_id: string;
  total_gasto: number;
  maior_gasto: number;
  ticket_medio: number;
  quantidade_de_pagamentos: number;
  /** AAAA-MM-DD, ou null se nunca pagou. */
  ultimo_pagamento: string | null;
}

export interface TutorPayment {
  id: string;
  date: string;
  category: string | null;
  payment_method: string | null;
  description: string | null;
  reference_type: string | null;
  reference_id: string | null;
  gross_amount: number;
  discount_amount: number;
  fee_amount: number;
  net_amount: number;
}

export interface CustomerRankingRow {
  tutor_id: string;
  name: string;
  total: number;
  payments: number;
  returning: boolean;
}

export interface InactiveCustomerRow {
  tutor_id: string;
  name: string;
  last_payment: string;
  total_spent: number;
}

/** Relatório de clientes (tutores) de um mês. */
export interface CustomersReport {
  period: string;
  active_customers: number;
  new_customers: number;
  paying_customers: number;
  returning_customers: number;
  first_time_customers: number;
  revenue_from_customers: number;
  average_per_customer: number;
  top_customers: CustomerRankingRow[];
  inactive_days_threshold: number;
  inactive_customers: InactiveCustomerRow[];
}
