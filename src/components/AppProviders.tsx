'use client';

import React, { useEffect, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { Toaster, toast } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import dayjs from 'dayjs';
import 'dayjs/locale/pt-br';
import 'dayjs/locale/es';
import i18n, { persistLanguage, trocarIdioma } from '@/lib/i18n/instance';
import { STORAGE_KEY, SUPPORTED_LANGUAGES, type AppLanguage } from '@/lib/i18n/resources';
import { getApiMessage } from '@/app/types/api-response';
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import { instalarCapturaDeErros } from '@/lib/client-telemetry';
import { limparDadoPessoalLegado } from '@/lib/session';
import { useTemaEscuro } from '@/hooks/useTemaEscuro';

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: {
      /** Se true, o toast automatico de sucesso (baseado em `message` do backend) fica desativado. */
      silent?: boolean;
    };
  }
}

function dayjsLocaleFor(code: string) {
  const base = (code || 'pt').split('-')[0];
  if (base === 'en') return 'en';
  if (base === 'es') return 'es';
  return 'pt-br';
}

/** Componente à parte: a troca de tema redesenha só os avisos, não o app inteiro. */
function Avisos() {
  return <Toaster richColors position="top-right" theme={useTemaEscuro() ? 'dark' : 'light'} />;
}

export default function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            // Insistir contra 4xx nao ajuda — 429 em especial vira bola de
            // neve, porque o limite do backend e por janela de tempo e cada
            // retry consome a janela seguinte.
            retry: (falhas, erro) => {
              const status = (erro as { response?: { status?: number } })?.response?.status;
              if (status && status >= 400 && status < 500) return false;
              return falhas < 2;
            },
          },
        },
        // Falha ao CARREGAR (query) sem dado anterior na tela: até 01/10/2026
        // isso virava estado vazio em silêncio — "Nenhum paciente cadastrado"
        // depois de um 5xx. As telas principais mostram `EstadoErro`; este
        // toast cobre todas as outras. Só servidor fora/lento (5xx, sem
        // resposta, 429): 401 e 402 já têm tratamento no interceptor, e 403/404
        // são resposta de negócio que a própria tela decide como mostrar. O
        // `id` fixo junta várias queries falhando ao mesmo tempo num toast só.
        queryCache: new QueryCache({
          onError: (erro, query) => {
            if (query.state.data !== undefined) return;
            const status = (erro as { response?: { status?: number } })?.response?.status;
            if (status && status < 500 && status !== 429) return;
            toast.error(getApiErrorMessage(erro, i18n.t('shared.loadData')), {
              id: 'erro-ao-carregar',
            });
          },
        }),
        // Endpoints ja migrados para o envelope { success, message, data } tem a mensagem
        // "grudada" no resultado da mutation pelo interceptor do axios (src/lib/axios.ts).
        // Quando presente, ela substitui o toast fixo que cada tela definiria manualmente.
        mutationCache: new MutationCache({
          // `meta: { silent: true }` opta uma mutation especifica fora do toast automatico
          // (ex: marcar notificacao como lida — acao de alta frequencia, nunca teve feedback visual).
          onSuccess: (data, _variables, _context, mutation) => {
            if (mutation.meta?.silent) return;
            const message = getApiMessage(data);
            if (message) toast.success(message);
          },
        }),
      }),
  );

  // Erro fora da árvore de componentes e promise rejeitada sem handler (E15):
  // nada disso passa pelos `error.tsx`, e sem esta captura não deixa rastro
  // em lugar nenhum.
  useEffect(() => instalarCapturaDeErros(), []);

  // E-mail gravado por sessões anteriores a 01/10/2026 (ver lib/session.ts).
  useEffect(() => limparDadoPessoalLegado(), []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw && SUPPORTED_LANGUAGES.includes(raw as AppLanguage)) {
        void trocarIdioma(raw as AppLanguage);
      }
    } catch {
      /* ignore */
    }

    const onLang = (lng: string) => {
      if (SUPPORTED_LANGUAGES.includes(lng as AppLanguage)) {
        persistLanguage(lng as AppLanguage);
        dayjs.locale(dayjsLocaleFor(lng));
      }
    };
    i18n.on('languageChanged', onLang);
    return () => {
      i18n.off('languageChanged', onLang);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <TooltipProvider>
          {children}
          <Avisos />
        </TooltipProvider>
      </I18nextProvider>
    </QueryClientProvider>
  );
}
