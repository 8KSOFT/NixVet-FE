'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/hooks/useTranslation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { getStoredUserRole } from '@/lib/role-permissions';
import { useConfigNfseQuery } from '@/hooks/apiHooks/useSuperadminFinance';
import { useNoCliente } from '@/hooks/useNoCliente';
import { ConfigNfseForm } from '@/components/superadmin/ConfigNfseForm';
import { Button } from '@/components/ui/button';

/** Superadmin > Financeiro > Nota fiscal: código do serviço e alíquotas da NFS-e. */
export default function SuperadminNotaFiscalPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { data: config, isLoading, isError, refetch } = useConfigNfseQuery();
  // O que aparece depende do estado da query: antes da hidratação, sempre o
  // "carregando", para o HTML do servidor bater com o primeiro render do cliente.
  const noCliente = useNoCliente();

  useEffect(() => {
    if (getStoredUserRole() !== 'superadmin') {
      toast.error(t('superadminFinance.toasts.forbidden'));
      router.replace('/dashboard');
    }
  }, [router, t]);

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-6">
      <div>
        <Link
          href="/superadmin/finance"
          className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3" /> {t('superadminNfse.back')}
        </Link>
        <h1 className="text-xl font-semibold text-foreground">{t('superadminNfse.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('superadminNfse.subtitle')}</p>
      </div>

      {!noCliente || isLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> {t('superadminNfse.loading')}
        </div>
      ) : isError || !config ? (
        <div className="space-y-2">
          <p className="text-sm text-red-600 dark:text-state-danger-fg">{t('superadminNfse.loadError')}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            {t('superadminNfse.retry')}
          </Button>
        </div>
      ) : (
        <ConfigNfseForm key={config.atualizadoEm ?? 'ambiente'} config={config} />
      )}
    </div>
  );
}
