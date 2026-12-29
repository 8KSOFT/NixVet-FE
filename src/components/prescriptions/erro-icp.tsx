'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { detalhesParaCopiar, type ErroIcp } from '@/lib/assinatura-icp';

/**
 * Erro da assinatura ICP com "Ver detalhes" (PV-272): o retorno original da
 * Certillion, copiável, para o suporte não precisar reproduzir o erro.
 */
export function ErroIcpBox({ erro, children }: { erro: ErroIcp; children?: React.ReactNode }) {
  const { t } = useTranslation();
  const [aberto, setAberto] = useState(false);
  const texto = detalhesParaCopiar(erro);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      toast.success(t('prescriptions.dialog.signature.icp.detailsCopied'));
    } catch {
      toast.error(t('prescriptions.dialog.signature.icp.detailsCopyError'));
    }
  };

  return (
    <div role="alert" className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
      <div className="flex items-start gap-2 text-destructive">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <p>{erro.mensagem}</p>
      </div>
      {children}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setAberto((v) => !v)} aria-expanded={aberto}>
          {aberto ? t('prescriptions.dialog.signature.icp.hideDetails') : t('prescriptions.dialog.signature.icp.showDetails')}
        </Button>
        {aberto && (
          <Button type="button" variant="outline" size="sm" onClick={copiar}>
            <Copy className="mr-1 h-3.5 w-3.5" />
            {t('prescriptions.dialog.signature.icp.copyDetails')}
          </Button>
        )}
      </div>
      {aberto && (
        <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-all rounded bg-muted p-2 text-xs" data-testid="erro-icp-detalhes">
          {texto}
        </pre>
      )}
    </div>
  );
}
