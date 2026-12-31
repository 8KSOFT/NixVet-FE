'use client';

import { useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, Save } from 'lucide-react';
import { toast } from 'sonner';
import type { ConfigNfse, ResultadoAplicacaoNfse } from '@/app/types/superadmin-finance';
import { useAplicarConfigNfseMutation, useSalvarConfigNfseMutation } from '@/hooks/apiHooks/useSuperadminFinance';
import { lerPorcentagem, mostrarPorcentagem } from '@/lib/porcentagem';
import { problemaDe } from '@/lib/problem';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

const ALIQUOTAS = ['iss', 'pis', 'cofins', 'csll', 'inss', 'ir'] as const;
type Aliquota = (typeof ALIQUOTAS)[number];

/**
 * Formulário da configuração da NFS-e (superadmin). Recebe a configuração já
 * carregada e guarda o rascunho em estado próprio: quem monta passa `key` com a
 * data da última gravação, então o formulário recomeça do servidor depois de
 * salvar, sem efeito que copie a query para o estado.
 */
export function ConfigNfseForm({ config }: { config: ConfigNfse }) {
  const { t } = useTranslation();
  const salvar = useSalvarConfigNfseMutation();
  const aplicar = useAplicarConfigNfseMutation();

  const [codigo, setCodigo] = useState(config.codigoMunicipal);
  const [descricao, setDescricao] = useState(config.descricaoServico);
  const [taxas, setTaxas] = useState<Record<Aliquota, string>>(() => {
    const a = config.aliquotas;
    return {
      iss: mostrarPorcentagem(a?.iss),
      pis: mostrarPorcentagem(a?.pis ?? 0),
      cofins: mostrarPorcentagem(a?.cofins ?? 0),
      csll: mostrarPorcentagem(a?.csll ?? 0),
      inss: mostrarPorcentagem(a?.inss ?? 0),
      ir: mostrarPorcentagem(a?.ir ?? 0),
    };
  });
  const [reterIss, setReterIss] = useState(config.aliquotas?.retainIss ?? false);
  const [tentouSalvar, setTentouSalvar] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoAplicacaoNfse | null>(null);

  const lidas = Object.fromEntries(ALIQUOTAS.map((k) => [k, lerPorcentagem(taxas[k])])) as Record<
    Aliquota,
    number | null
  >;
  const invalidas = ALIQUOTAS.filter((k) => lidas[k] === null);
  const formularioValido = invalidas.length === 0 && !!codigo.trim() && !!descricao.trim();
  // "Aplicar" leva às assinaturas o que está gravado, não o rascunho: com
  // alteração por salvar, o botão fica desligado para não aplicar a versão velha.
  const salvo = config.aliquotas;
  const alterado =
    codigo.trim() !== config.codigoMunicipal ||
    descricao.trim() !== config.descricaoServico ||
    reterIss !== (salvo?.retainIss ?? false) ||
    ALIQUOTAS.some((k) => lidas[k] !== (salvo ? salvo[k] : k === 'iss' ? null : 0));

  const onSalvar = async () => {
    setTentouSalvar(true);
    if (!formularioValido) return;
    try {
      await salvar.mutateAsync({
        municipalServiceCode: codigo.trim(),
        serviceDescription: descricao.trim(),
        iss: lidas.iss!,
        pis: lidas.pis!,
        cofins: lidas.cofins!,
        csll: lidas.csll!,
        inss: lidas.inss!,
        ir: lidas.ir!,
        retainIss: reterIss,
      });
      toast.success(t('superadminNfse.toasts.saved'));
    } catch (error) {
      toast.error(problemaDe(error)?.detail ?? t('superadminNfse.toasts.saveError'));
    }
  };

  const onAplicar = async () => {
    setConfirmando(false);
    try {
      const r = await aplicar.mutateAsync();
      setResultado(r);
      if (r.falhas.length === 0) toast.success(t('superadminNfse.toasts.applied', { count: r.atualizadas }));
      else toast.warning(t('superadminNfse.toasts.appliedWithFailures', { count: r.falhas.length }));
    } catch (error) {
      toast.error(problemaDe(error)?.detail ?? t('superadminNfse.toasts.applyError'));
    }
  };

  const atualizadoEm = config.atualizadoEm ? new Date(config.atualizadoEm).toLocaleString('pt-BR') : null;

  return (
    <div className="space-y-6">
      {config.origem === 'ambiente' ? (
        <div className="flex gap-2 rounded-md border border-amber-200 dark:border-state-warning-fg/30 bg-amber-50 dark:bg-state-warning-bg p-3 text-sm text-amber-800 dark:text-state-warning-fg">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>{t('superadminNfse.originEnv')}</p>
        </div>
      ) : (
        atualizadoEm && <p className="text-xs text-muted-foreground">{t('superadminNfse.updatedAt', { date: atualizadoEm })}</p>
      )}
      {!config.aliquotas && (
        <div className="flex gap-2 rounded-md border border-red-200 dark:border-state-danger-fg/30 bg-red-50 dark:bg-state-danger-bg p-3 text-sm text-red-700 dark:text-state-danger-fg">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>{t('superadminNfse.noIss')}</p>
        </div>
      )}

      <Card>
        <CardContent className="space-y-4 p-5">
          <h2 className="text-base font-semibold text-foreground">{t('superadminNfse.serviceTitle')}</h2>
          <div className="space-y-1.5">
            <Label htmlFor="nfse-codigo">{t('superadminNfse.serviceCode')}</Label>
            <Input
              id="nfse-codigo"
              value={codigo}
              maxLength={20}
              onChange={(e) => setCodigo(e.target.value)}
              className="md:max-w-xs"
            />
            <p className="text-xs text-muted-foreground">{t('superadminNfse.serviceCodeHint')}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nfse-descricao">{t('superadminNfse.serviceDescription')}</Label>
            <Textarea
              id="nfse-descricao"
              value={descricao}
              maxLength={500}
              rows={3}
              onChange={(e) => setDescricao(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div>
            <h2 className="text-base font-semibold text-foreground">{t('superadminNfse.taxesTitle')}</h2>
            <p className="text-xs text-muted-foreground">{t('superadminNfse.taxesHint')}</p>
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {ALIQUOTAS.map((k) => {
              const erro = tentouSalvar && lidas[k] === null;
              return (
                <div key={k} className="space-y-1.5">
                  <Label htmlFor={`nfse-${k}`}>{t(`superadminNfse.taxes.${k}`)}</Label>
                  <div className="relative">
                    <Input
                      id={`nfse-${k}`}
                      inputMode="decimal"
                      value={taxas[k]}
                      aria-invalid={erro || undefined}
                      onChange={(e) => setTaxas((atual) => ({ ...atual, [k]: e.target.value }))}
                      className="pr-7"
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                      %
                    </span>
                  </div>
                  {erro && <p className="text-xs text-red-600 dark:text-state-danger-fg">{t('superadminNfse.invalidRate')}</p>}
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-3">
            <Switch id="nfse-reter" checked={reterIss} onCheckedChange={setReterIss} />
            <Label htmlFor="nfse-reter">{t('superadminNfse.retainIss')}</Label>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <Button onClick={onSalvar} disabled={salvar.isPending}>
          {salvar.isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          {t('superadminNfse.save')}
        </Button>
        <p className="text-xs text-muted-foreground">{t('superadminNfse.saveHint')}</p>
      </div>

      <Card>
        <CardContent className="space-y-3 p-5">
          <h2 className="text-base font-semibold text-foreground">{t('superadminNfse.applyTitle')}</h2>
          <p className="text-sm text-muted-foreground">
            {t('superadminNfse.applyDescription', { count: config.assinaturas })}
          </p>
          <Button
            variant="outline"
            onClick={() => setConfirmando(true)}
            disabled={aplicar.isPending || alterado || !config.aliquotas || config.assinaturas === 0}
          >
            {aplicar.isPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            {t('superadminNfse.apply')}
          </Button>
          {alterado ? (
            <p className="text-xs text-muted-foreground">{t('superadminNfse.applyNeedsSave')}</p>
          ) : (
            !config.aliquotas && <p className="text-xs text-muted-foreground">{t('superadminNfse.applyNeedsIss')}</p>
          )}

          {resultado && (
            <div className="space-y-2 border-t pt-3">
              <p className="flex items-center gap-1.5 text-sm text-foreground">
                <CheckCircle2 className="size-4 text-green-600 dark:text-state-success-fg" />
                {t('superadminNfse.result', { updated: resultado.atualizadas, total: resultado.total })}
              </p>
              {resultado.falhas.length > 0 && (
                <ul className="space-y-1.5">
                  {resultado.falhas.map((f) => (
                    <li key={f.tenantId} className="rounded-md bg-red-50 dark:bg-state-danger-bg px-3 py-2 text-xs text-red-700 dark:text-state-danger-fg">
                      <span className="font-medium">{f.clinica}</span>: {f.motivo}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('superadminNfse.confirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('superadminNfse.confirmDescription', { count: config.assinaturas })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('superadminNfse.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={onAplicar}>{t('superadminNfse.apply')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
