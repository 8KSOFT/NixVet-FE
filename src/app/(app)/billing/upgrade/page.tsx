'use client';

import React, { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/hooks/useTranslation';
import { CentralDePlano } from '@/components/billing/CentralDePlano';
import { useBillingStatusQuery } from '@/hooks/apiHooks/useBilling';
import { statusBloqueado } from '@/lib/billing-block';

/**
 * Tela de quem está bloqueado e não alcança as configurações. Quem não está é
 * levado para a tela de assinatura, o lugar único de ver e trocar de plano.
 */
export default function BillingUpgradePage() {
  const { t } = useTranslation('common');
  const router = useRouter();
  const { data: billing } = useBillingStatusQuery();

  const estavaBloqueada = useRef(false);
  const status = billing?.status;
  // `read_only` lê tudo, a tela de assinatura inclusive.
  const presa = statusBloqueado(status) && status !== 'read_only';
  useEffect(() => {
    if (!status) return;
    if (presa) {
      estavaBloqueada.current = true;
      return;
    }
    // Acabou de ser liberada (pagamento ou superadmin): volta ao sistema.
    router.replace(estavaBloqueada.current ? '/dashboard' : '/settings/billing');
  }, [status, presa, router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-muted/40 p-6">
      <div className="mb-6 text-center">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{t('billingUpgrade.chooseTitle')}</h1>
        <p className="mt-2 text-muted-foreground">{t('billingUpgrade.chooseSubtitle')}</p>
      </div>
      <div className="w-full max-w-5xl">
        <CentralDePlano />
      </div>
    </div>
  );
}
