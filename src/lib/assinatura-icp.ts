import { problemaDe } from '@/lib/problem';
import type { SignPrescriptionPayload } from '@/app/types/prescription';

/**
 * Assinatura ICP-Brasil pela Certillion (PV-272) — o que sobrevive à ida ao PSC.
 *
 * Para autorizar o certificado o navegador sai do NixVet e volta em
 * `/assinatura/retorno`. A receita que o veterinário pediu para assinar fica
 * no `sessionStorage` (só esta aba, some ao fechar) para a assinatura
 * continuar sozinha na volta. Nada de token aqui: o token do PSC fica só no
 * servidor.
 */

const CHAVE = 'nixvet:icp:pendente';
/** Uma autorização esquecida não deve assinar nada horas depois. */
const VALIDADE_MS = 15 * 60_000;

export interface AssinaturaPendente {
  prescriptionId: string;
  payload: SignPrescriptionPayload;
  criadaEm: number;
}

export function guardarPendente(
  prescriptionId: string,
  payload: SignPrescriptionPayload,
  agora = Date.now(),
): void {
  try {
    const p: AssinaturaPendente = { prescriptionId, payload, criadaEm: agora };
    sessionStorage.setItem(CHAVE, JSON.stringify(p));
  } catch {
    // Sem storage (modo privado restrito): a volta só autoriza, e o vet clica de novo.
  }
}

/** Lê e apaga: a assinatura pendente é usada uma vez só. */
export function consumirPendente(agora = Date.now()): AssinaturaPendente | null {
  let bruto: string | null = null;
  try {
    bruto = sessionStorage.getItem(CHAVE);
    sessionStorage.removeItem(CHAVE);
  } catch {
    return null;
  }
  if (!bruto) return null;
  try {
    const p = JSON.parse(bruto) as Partial<AssinaturaPendente>;
    if (
      typeof p.prescriptionId !== 'string' ||
      !p.payload ||
      typeof p.criadaEm !== 'number' ||
      agora - p.criadaEm > VALIDADE_MS
    ) {
      return null;
    }
    return p as AssinaturaPendente;
  } catch {
    return null;
  }
}

/** Códigos que a API devolve no fluxo ICP. */
export type CodigoIcp =
  | 'ICP_AUTORIZACAO_NECESSARIA'
  | 'ICP_RESULTADO_INDETERMINADO'
  | 'ICP_RECUSADO'
  | 'ICP_CERTILLION_INDISPONIVEL'
  | 'ICP_PDF_GRANDE'
  | 'ICP_STATE_INVALIDO'
  | (string & {});

export interface ErroIcp {
  status: number;
  code?: CodigoIcp;
  mensagem: string;
  /** Retorno original da Certillion, para o "Ver detalhes". */
  diagnostico?: Record<string, unknown>;
  requestId?: string;
}

/** Extrai do erro da API o que a tela ICP precisa. */
export function erroIcpDe(error: unknown, fallback: string): ErroIcp {
  const p = problemaDe(error);
  const corpo = (error as { response?: { data?: unknown } } | null)?.response?.data;
  const diagnostico =
    corpo && typeof corpo === 'object' && 'diagnostico' in corpo
      ? ((corpo as { diagnostico?: unknown }).diagnostico as Record<string, unknown> | undefined)
      : undefined;
  return {
    status: p?.status ?? 0,
    code: p?.code,
    mensagem: p?.detail || fallback,
    ...(diagnostico && typeof diagnostico === 'object' ? { diagnostico } : {}),
    ...(p?.instance ? { requestId: p.instance } : {}),
  };
}

/** Texto para copiar e mandar ao suporte. */
export function detalhesParaCopiar(e: ErroIcp): string {
  return JSON.stringify(
    {
      status: e.status,
      code: e.code ?? null,
      mensagem: e.mensagem,
      request_id: e.requestId ?? null,
      certillion: e.diagnostico ?? null,
    },
    null,
    2,
  );
}
