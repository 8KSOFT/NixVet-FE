'use client';

import { useMemo, useSyncExternalStore } from 'react';
import i18n from 'i18next';
import {
  Trans as TransOriginal,
  useTranslation as useTranslationOriginal,
  type UseTranslationOptions,
} from 'react-i18next';
import { IDIOMA_DO_SERVIDOR } from '@/lib/i18n/resources';

// Fora do hook porque a biblioteca compara a referência das opções a cada render.
const SEM_OPCOES: UseTranslationOptions<undefined> = {};
const OPCOES_DO_SERVIDOR: UseTranslationOptions<undefined> = { lng: IDIOMA_DO_SERVIDOR };

function assinarIdioma(avisar: () => void) {
  i18n.on('languageChanged', avisar);
  return () => i18n.off('languageChanged', avisar);
}

function useTranslationNaHidratacao(ns?: string) {
  const idioma = useSyncExternalStore(
    assinarIdioma,
    () => i18n.language,
    () => IDIOMA_DO_SERVIDOR,
  );
  // `language` vazio é instância não inicializada (só em teste): nada a corrigir.
  const hidratando = Boolean(i18n.language) && idioma !== i18n.language;
  const resultado = useTranslationOriginal(ns, hidratando ? OPCOES_DO_SERVIDOR : SEM_OPCOES);

  return useMemo(() => {
    if (!hidratando) return resultado;
    // Moeda, datas e o seletor de idioma leem `i18n.language`, não o `t`.
    const i18nDoServidor = Object.create(resultado.i18n, {
      language: { value: IDIOMA_DO_SERVIDOR, enumerable: true },
      resolvedLanguage: { value: IDIOMA_DO_SERVIDOR, enumerable: true },
    }) as typeof resultado.i18n;
    return { t: resultado.t, i18n: i18nDoServidor, ready: resultado.ready };
  }, [hidratando, resultado]);
}

/**
 * `useTranslation` do projeto. Use este, não o do `react-i18next` (o lint cobra).
 *
 * O servidor sempre desenha em português, e o idioma salvo é aplicado pelo
 * `AppProviders` assim que o layout hidrata. Todo `loading.tsx` cria um Suspense, e
 * o React hidrata a página DEPOIS do layout: com inglês ou espanhol salvo, a página
 * hidratava já traduzida em cima do HTML em português, erro #418 em toda abertura.
 *
 * Aqui o primeiro render é em português, igual ao servidor, e a tradução entra logo
 * em seguida. Com o app em português, e em navegação dentro do app, nada muda.
 */
export const useTranslation = useTranslationNaHidratacao as typeof useTranslationOriginal;

/** `Trans` do projeto: o original lê o idioma da instância e tem o mesmo problema. */
export const Trans = function TransNaHidratacao(props: Parameters<typeof TransOriginal>[0]) {
  const { t } = useTranslation();
  return <TransOriginal t={t} {...props} />;
} as typeof TransOriginal;
