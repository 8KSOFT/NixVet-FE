import type { SessionUser } from '@/lib/session';
export interface BillingStatus {
  status: string;
  trialEndsAt: string | null;
  billingPlan: string | null;
  cancelAt?: string | null;
  /** Há assinatura no Asaas: clínica liberada à mão fica `active` sem ela. */
  hasSubscription?: boolean;
}

export interface Invoice {
  date: string;
  value: number;
  invoiceUrl: string | null;
  pdfUrl: string | null;
  status: SituacaoNfse;
  /** Motivo, quando a nota deu erro ou não foi pedida. */
  statusDetail: string | null;
}

/**
 * Situação da NFS-e, já normalizada pelo servidor (`situacao-nfse.ts` no BE).
 * NOT_REQUESTED: a nota não foi pedida e não vai sair sozinha. AWAITING:
 * pagamento registrado e nota ainda não criada.
 */
export type SituacaoNfse =
  | 'ISSUED'
  | 'PROCESSING'
  | 'ERROR'
  | 'CANCELLED'
  | 'NOT_REQUESTED'
  | 'AWAITING';

export interface CancelBillingResponse {
  message?: string;
  cancelAt?: string | null;
}

export interface ActivateBillingPayload {
  plan: string;
  billingType: 'CREDIT_CARD' | 'BOLETO' | 'PIX';
  cpfCnpj: string;
  /**
   * `client_id` do GA4 (cookie `_ga`). Vai junto para cobrir a clínica que se
   * cadastrou antes desta captura existir: o backend só grava se ainda não
   * houver nada, e é o `purchase` do webhook — o evento que carrega dinheiro
   * — que depende dele para ter origem.
   */
  gaClientId?: string;
}

export interface ActivateBillingResponse {
  paymentUrl?: string | null;
}

/** Corpo de `POST /billing/register`. */
export interface RegisterClinicPayload {
  turnstileToken: string | null;
  clinicName: string;
  clinicCode: string;
  adminName: string;
  adminEmail: string;
  adminPassword: string;
  cpfCnpj: string;
  phone: string;
  /** `undefined` quando não houve aceite de cookies (opcional no backend). */
  gaClientId?: string;
}

/** `data` do envelope de `POST /billing/register` (já desembrulhado). */
export interface RegisterClinicResponse {
  user?: SessionUser;
  tenantCode?: string;
  tenantId?: string;
  adminEmail?: string;
}
