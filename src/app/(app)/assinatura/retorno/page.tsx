'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ErroIcpBox } from '@/components/prescriptions/erro-icp';
import { useRetornoIcpMutation, useSignPrescriptionMutation } from '@/hooks/apiHooks/usePrescriptions';
import { consumirPendente, erroIcpDe, type ErroIcp } from '@/lib/assinatura-icp';

type Fase = 'autorizando' | 'assinando' | 'assinada' | 'autorizado' | 'erro';

/**
 * Volta do PSC depois de o veterinário autorizar o certificado (PV-272).
 *
 * Troca o `code` pela sessão de assinatura e, se havia uma receita esperando,
 * assina na sequência. O `code` sai da barra de endereço assim que é usado.
 */
function RetornoConteudo() {
  const { t } = useTranslation();
  const params = useSearchParams();
  const retorno = useRetornoIcpMutation();
  const assinar = useSignPrescriptionMutation();
  const [fase, setFase] = useState<Fase>('autorizando');
  const [erro, setErro] = useState<ErroIcp | null>(null);
  // O `state` é de uso único no servidor: o efeito não pode rodar duas vezes.
  const iniciou = useRef(false);

  useEffect(() => {
    if (iniciou.current) return;
    iniciou.current = true;

    const code = params.get('code');
    const state = params.get('state');
    const erroPsc = params.get('error');
    window.history.replaceState(null, '', '/assinatura/retorno');

    void (async () => {
      if (erroPsc || !code || !state) {
        consumirPendente();
        setErro({
          status: 0,
          mensagem: t('assinaturaRetorno.cancelled'),
          ...(erroPsc
            ? { diagnostico: { etapa: 'authorize', error: erroPsc, error_description: params.get('error_description') } }
            : {}),
        });
        setFase('erro');
        return;
      }
      try {
        await retorno.mutateAsync({ code, state });
      } catch (e) {
        consumirPendente();
        setErro(erroIcpDe(e, t('assinaturaRetorno.authorizeError')));
        setFase('erro');
        return;
      }
      const pendente = consumirPendente();
      if (!pendente) {
        setFase('autorizado');
        return;
      }
      setFase('assinando');
      try {
        await assinar.mutateAsync({ id: pendente.prescriptionId, payload: pendente.payload });
        setFase('assinada');
      } catch (e) {
        setErro(erroIcpDe(e, t('prescriptions.toast.signError')));
        setFase('erro');
      }
    })();
    // Roda uma vez, na chegada do PSC.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto max-w-lg space-y-4 p-6">
      <h1 className="text-xl font-semibold">{t('assinaturaRetorno.title')}</h1>

      {(fase === 'autorizando' || fase === 'assinando') && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Loader2 className="h-4 w-4 animate-spin" />
          {fase === 'autorizando' ? t('assinaturaRetorno.authorizing') : t('assinaturaRetorno.signing')}
        </p>
      )}

      {(fase === 'assinada' || fase === 'autorizado') && (
        <p className="flex items-center gap-2 text-sm text-emerald-700" role="status">
          <CheckCircle2 className="h-5 w-5" />
          {fase === 'assinada' ? t('assinaturaRetorno.signed') : t('assinaturaRetorno.authorized')}
        </p>
      )}

      {fase === 'erro' && erro && <ErroIcpBox erro={erro} />}

      {fase !== 'autorizando' && fase !== 'assinando' && (
        <Button asChild>
          <Link href="/prescriptions">{t('assinaturaRetorno.backToPrescriptions')}</Link>
        </Button>
      )}
    </div>
  );
}

export default function RetornoAssinaturaPage() {
  return (
    <Suspense fallback={null}>
      <RetornoConteudo />
    </Suspense>
  );
}
