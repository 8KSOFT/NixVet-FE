'use client';

import { useTranslation } from 'react-i18next';
import { Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { IcpStatus } from '@/app/types/prescription';

export type MetodoAssinatura = 'ADVANCED' | 'QUALIFIED_ICP';

/** PSC do certificado local (A1/A3 pelo app Certillion). */
export const PSC_LOCAL = 'CERTILLION_SIGNER';

interface Props {
  icp: IcpStatus | undefined;
  metodo: MetodoAssinatura;
  onMetodo: (m: MetodoAssinatura) => void;
  psc: string;
  onPsc: (psc: string) => void;
  onEncerrarSessao: () => void;
  encerrando: boolean;
}

/**
 * Escolha entre a assinatura avançada do NixVet e a qualificada ICP-Brasil
 * pela Certillion (PV-272). Só aparece quando a API diz que a clínica pode
 * usar ICP; caso contrário a tela continua como sempre foi.
 */
export function MetodoAssinaturaSelector({ icp, metodo, onMetodo, psc, onPsc, onEncerrarSessao, encerrando }: Props) {
  const { t } = useTranslation();
  if (!icp?.disponivel) return null;

  const nomePsc = (p: string) => (p === PSC_LOCAL ? t('prescriptions.dialog.signature.icp.localCertificate') : p);
  const opcoes: MetodoAssinatura[] = ['ADVANCED', 'QUALIFIED_ICP'];

  return (
    <div className="space-y-3">
      <div>
        <Label className="text-sm font-medium">{t('prescriptions.dialog.signature.icp.methodLabel')}</Label>
        <div className="mt-2 space-y-2">
          {opcoes.map((m) => (
            <label
              key={m}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors ${
                metodo === m ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'
              }`}
            >
              <input
                type="radio"
                name="signing_method"
                className="mt-1 h-4 w-4 accent-primary"
                checked={metodo === m}
                onChange={() => onMetodo(m)}
              />
              <div>
                <p className="font-medium">{t(`prescriptions.dialog.signature.icp.methods.${m}.label`)}</p>
                <p className="text-xs text-muted-foreground">
                  {t(`prescriptions.dialog.signature.icp.methods.${m}.description`)}
                </p>
              </div>
            </label>
          ))}
        </div>
      </div>

      {metodo === 'QUALIFIED_ICP' && (
        <div className="space-y-2 rounded-lg border p-3">
          <Label className="text-sm" htmlFor="icp-psc">
            {t('prescriptions.dialog.signature.icp.pscLabel')}
          </Label>
          <Select value={psc} onValueChange={onPsc}>
            <SelectTrigger id="icp-psc">
              <SelectValue placeholder={t('prescriptions.dialog.signature.icp.pscPlaceholder')} />
            </SelectTrigger>
            <SelectContent>
              {icp.pscs.map((p) => (
                <SelectItem key={p} value={p}>
                  {nomePsc(p)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {icp.sessao ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-700">
              <span className="flex items-center gap-1">
                <ShieldCheck className="h-4 w-4" />
                {t('prescriptions.dialog.signature.icp.sessionActive', {
                  psc: nomePsc(icp.sessao.psc),
                  time: new Date(icp.sessao.expira_em).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                })}
              </span>
              <Button type="button" variant="ghost" size="sm" onClick={onEncerrarSessao} disabled={encerrando}>
                {encerrando && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}
                {t('prescriptions.dialog.signature.icp.endSession')}
              </Button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">{t('prescriptions.dialog.signature.icp.authorizeHint')}</p>
          )}

          {icp.ambiente === 'test' && (
            <p className="text-xs text-amber-700">{t('prescriptions.dialog.signature.icp.testKeyNotice')}</p>
          )}
        </div>
      )}
    </div>
  );
}
