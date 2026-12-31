'use client';

import { useTranslation } from '@/hooks/useTranslation';
import type { SituacaoNfse as Situacao } from '@/app/types/billing';
import { cn } from '@/lib/utils';

const COR: Record<Situacao, string> = {
  ISSUED: 'text-green-700 dark:text-state-success-fg',
  PROCESSING: 'text-muted-foreground',
  AWAITING: 'text-muted-foreground',
  ERROR: 'text-red-600 dark:text-state-danger-fg',
  NOT_REQUESTED: 'text-amber-700 dark:text-state-warning-fg',
  CANCELLED: 'text-muted-foreground',
};

/**
 * Situação da NFS-e de uma fatura paga. O texto vem da situação que o servidor
 * descobriu (nota no Asaas, configuração da assinatura, webhook da nota), e não
 * de "nada gravado = pendente". Erro e nota não solicitada mostram o motivo.
 */
export function SituacaoNfse({
  status,
  detalhe,
}: {
  status: Situacao;
  detalhe?: string | null;
}) {
  const { t } = useTranslation();
  // Situação que o servidor venha a criar e o front não conheça: cai em
  // "aguardando" em vez de mostrar a chave crua.
  const conhecida: Situacao = status in COR ? status : 'AWAITING';
  const mostraDetalhe = !!detalhe && (conhecida === 'ERROR' || conhecida === 'NOT_REQUESTED');
  return (
    <div>
      <p className={cn('text-xs font-medium', COR[conhecida])}>
        {t(`settingsBilling.nfseStatus.${conhecida}`)}
      </p>
      {mostraDetalhe && <p className="mt-0.5 max-w-md text-xs text-muted-foreground">{detalhe}</p>}
    </div>
  );
}
