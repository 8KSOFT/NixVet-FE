import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import en from '@/locales/en/common.json';
import es from '@/locales/es/common.json';
import pt from '@/locales/pt/common.json';
import { PLANS } from '@/lib/plans';
import { trocarIdioma } from '@/lib/i18n/instance';
import { usePlanFullLabel, usePlanOptions, usePlanShortLabel, usePlanText } from '@/lib/i18n/plans';

type TextoDoPlano = { name: string; tagline: string; features: Record<string, string> };
const idiomas = { pt, en, es } as unknown as Record<string, { plans: Record<string, TextoDoPlano> }>;

describe('textos dos planos nos três idiomas', () => {
  it.each(Object.keys(idiomas))('%s traduz nome, descrição e cada recurso de todos os planos', (lng) => {
    for (const plano of PLANS) {
      const texto = idiomas[lng].plans[plano.id];
      expect(texto, `${lng}: falta plans.${plano.id}`).toBeDefined();
      expect(texto.name.trim()).not.toBe('');
      expect(texto.tagline.trim()).not.toBe('');
      expect(Object.keys(texto.features), `${lng}: recursos de ${plano.id}`).toHaveLength(plano.features.length);
    }
  });

  it('em português o texto é o mesmo do catálogo (a tradução não pode divergir do original)', () => {
    for (const plano of PLANS) {
      const texto = idiomas.pt.plans[plano.id];
      expect(texto.name).toBe(plano.name);
      expect(texto.tagline).toBe(plano.tagline);
      plano.features.forEach((f, i) => expect(texto.features[String(i)]).toBe(f));
    }
  });
});

describe('hooks de plano no idioma ativo', () => {
  afterEach(async () => {
    await trocarIdioma('pt');
  });

  it('usePlanText devolve nome, descrição e recursos do idioma ativo', async () => {
    const { result } = renderHook(() => usePlanText());
    expect(result.current('clinica').name).toBe('Clínica');
    expect(result.current('essencial').features).toHaveLength(5);

    await act(async () => {
      await trocarIdioma('en');
    });
    expect(result.current('clinica').name).toBe('Clinic');
    expect(result.current(PLANS[1]).tagline).toMatch(/growing clinics/);
  });

  it('usePlanOptions lista os planos com preço e o Enterprise manual no fim', async () => {
    const { result } = renderHook(() => usePlanOptions());
    expect(result.current.map((o) => o.value)).toEqual(['essencial', 'clinica', 'hospital', 'enterprise']);
    expect(result.current[1].label).toBe('Clínica: R$299/mês');

    await act(async () => {
      await trocarIdioma('es');
    });
    const es = renderHook(() => usePlanOptions()).result.current;
    expect(es[0].label).toBe('Esencial: R$179/mes');
  });

  it('usePlanShortLabel: plano do catálogo, enterprise, vazio e id desconhecido', () => {
    const { result } = renderHook(() => usePlanShortLabel());
    expect(result.current('hospital')).toBe('Hospital');
    expect(result.current('enterprise')).toBe('Enterprise');
    expect(result.current(null)).toBe('—');
    expect(result.current('legado')).toBe('legado');
  });

  it('usePlanFullLabel inclui o preço e cai no mesmo fallback', async () => {
    const { result } = renderHook(() => usePlanFullLabel());
    expect(result.current('essencial')).toBe('Essencial: R$179/mês');
    expect(result.current('enterprise')).toBe('Enterprise');
    expect(result.current(undefined)).toBe('—');
    expect(result.current('legado')).toBe('legado');

    await act(async () => {
      await trocarIdioma('en');
    });
    expect(result.current('hospital')).toBe('Hospital: R$499/month');
  });
});
