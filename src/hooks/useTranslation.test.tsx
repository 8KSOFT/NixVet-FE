import { act, render } from '@testing-library/react';
import { StrictMode } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { Trans as TransOriginal, useTranslation as useTranslationOriginal } from 'react-i18next';
import { afterEach, describe, expect, it } from 'vitest';
import { useCurrencyFormatter } from '@/lib/i18n/currency';
import { trocarIdioma } from '@/lib/i18n/instance';
import { Trans, useTranslation } from './useTranslation';

let renders: string[] = [];

function Titulo({ hook = useTranslation }: { hook?: typeof useTranslationOriginal }) {
  const { t, i18n } = hook();
  const texto = `${i18n.language}: ${t('patients.title')}`;
  renders.push(texto);
  return <h1>{texto}</h1>;
}

function Preco() {
  return <p>{useCurrencyFormatter()(1234.5)}</p>;
}

const ComTrans = ({ de: Componente }: { de: typeof TransOriginal }) => (
  <p>
    <Componente i18nKey="trialBanner.readOnly" components={{ b: <strong /> }} />
  </p>
);

let raiz: Root | undefined;
afterEach(async () => {
  act(() => raiz?.unmount());
  raiz = undefined;
  await act(() => trocarIdioma('pt'));
});

/** HTML em português, hidratado com o idioma salvo já aplicado: o que acontece na página dentro do Suspense. */
async function hidratar(tela: React.ReactElement, idioma: 'pt' | 'en' | 'es') {
  const caixa = document.createElement('div');
  caixa.innerHTML = renderToString(tela);
  const doServidor = caixa.textContent;
  await trocarIdioma(idioma);
  renders = [];
  const erros: string[] = [];
  await act(async () => {
    raiz = hydrateRoot(caixa, tela, { onRecoverableError: (e) => erros.push(String(e)) });
  });
  return { caixa, doServidor, erros, primeiro: renders[0] };
}

describe('useTranslation do projeto', () => {
  it('os originais quebram a hidratação com o app em outro idioma (motivo deste arquivo)', async () => {
    const hook = await hidratar(<Titulo hook={useTranslationOriginal} />, 'en');
    expect(hook.erros.join()).toMatch(/hydrat/i);
    act(() => raiz?.unmount());
    await trocarIdioma('pt');
    const trans = await hidratar(<ComTrans de={TransOriginal} />, 'en');
    expect(trans.erros.join()).toMatch(/hydrat/i);
  });

  it.each([
    ['en', 'en: Patients'],
    ['es', 'es: Pacientes'],
  ] as const)('hidrata em português e traduz em seguida: %s', async (idioma, esperado) => {
    const { caixa, doServidor, erros, primeiro } = await hidratar(
      <StrictMode>
        <Titulo />
      </StrictMode>,
      idioma,
    );
    expect(erros).toEqual([]);
    expect(primeiro).toBe(doServidor);
    expect(caixa.textContent).toBe(esperado);
  });

  it('moeda e Trans acompanham: primeiro como o servidor, depois no idioma', async () => {
    const preco = await hidratar(<Preco />, 'en');
    expect(preco.erros).toEqual([]);
    expect(preco.doServidor).toBe('R$ 1.234,50');
    expect(preco.caixa.textContent).toBe('U$ 1,234.50');
    act(() => raiz?.unmount());
    await trocarIdioma('pt');

    const trans = await hidratar(<ComTrans de={Trans} />, 'en');
    expect(trans.erros).toEqual([]);
    expect(trans.caixa.textContent).not.toBe(trans.doServidor);
    expect(trans.caixa.querySelector('strong')).not.toBeNull();
  });

  it('em português hidrata sem render a mais', async () => {
    await hidratar(<Titulo />, 'pt');
    expect(renders).toEqual(['pt: Pacientes']);
  });

  it('fora da hidratação já nasce no idioma ativo e acompanha a troca', async () => {
    await trocarIdioma('en');
    renders = [];
    const { container } = render(<Titulo />);
    expect(renders).toEqual(['en: Patients']);
    await act(() => trocarIdioma('es'));
    expect(container.textContent).toBe('es: Pacientes');
    expect(renders.some((r) => r === 'pt: Pacientes')).toBe(false);
  });
});
