import { describe, expect, it } from 'vitest';
import { QUICK_CREATE_ACTIONS } from '@/config/quick-create';
import {
  ATALHOS_PRIORITARIOS,
  MAX_BOTOES_NA_BARRA,
  escolherAtalhos,
  rotaSemBarra,
} from './mobile-action-bar';

const todas = QUICK_CREATE_ACTIONS;
const so = (...keys: string[]) => todas.filter((a) => keys.includes(a.key));
const chaves = (xs: { key: string }[]) => xs.map((a) => a.key);

describe('escolherAtalhos', () => {
  it('admin (todas as ações): 4 prioritários na barra e o resto no "Mais"', () => {
    const { visiveis, restantes } = escolherAtalhos(todas);

    expect(chaves(visiveis)).toEqual([...ATALHOS_PRIORITARIOS]);
    expect(visiveis).toHaveLength(MAX_BOTOES_NA_BARRA - 1);
    expect(restantes).toHaveLength(todas.length - 4);
  });

  it('não perde nem repete nenhuma ação entre a barra e o "Mais"', () => {
    const { visiveis, restantes } = escolherAtalhos(todas);

    expect(chaves([...visiveis, ...restantes]).sort()).toEqual(chaves(todas).sort());
  });

  it('cabendo tudo na barra, mostra tudo e não cria o "Mais"', () => {
    const recepcao = so('patient', 'owner', 'appointment');

    const { visiveis, restantes } = escolherAtalhos(recepcao);

    expect(chaves(visiveis)).toEqual(chaves(recepcao));
    expect(restantes).toEqual([]);
  });

  it('exatamente 5 ações cabem sem "Mais"', () => {
    const cinco = todas.slice(0, 5);
    const { visiveis, restantes } = escolherAtalhos(cinco);

    expect(visiveis).toHaveLength(5);
    expect(restantes).toHaveLength(0);
  });

  it('6 ações já precisam do "Mais": 4 visíveis e 2 dentro dele', () => {
    const { visiveis, restantes } = escolherAtalhos(todas.slice(0, 6));

    expect(visiveis).toHaveLength(4);
    expect(restantes).toHaveLength(2);
  });

  it('sem permissão para algum prioritário, completa com as demais na ordem original', () => {
    // sem agenda nem prescrição
    const permitidas = todas.filter((a) => !['appointment', 'prescription'].includes(a.key));

    const { visiveis } = escolherAtalhos(permitidas);

    expect(chaves(visiveis)).toEqual(['patient', 'medical-record', 'owner', 'team-member']);
  });

  it('sem nenhuma ação permitida, a barra fica vazia', () => {
    expect(escolherAtalhos([])).toEqual({ visiveis: [], restantes: [] });
  });

  it('todo atalho prioritário existe de verdade no menu "+ Novo"', () => {
    for (const key of ATALHOS_PRIORITARIOS) {
      expect(chaves(todas)).toContain(key);
    }
  });
});

describe('rotaSemBarra', () => {
  it.each(['/balcao', '/whatsapp', '/chatbot-workflows', '/chatbot-workflows/abc-123'])(
    '%s tem rodapé próprio: sem a barra',
    (rota) => {
      expect(rotaSemBarra(rota)).toBe(true);
    },
  );

  it.each(['/dashboard', '/calendar', '/patients', '/financeiro/contas-pagar', '/settings/produtos'])(
    '%s mostra a barra',
    (rota) => {
      expect(rotaSemBarra(rota)).toBe(false);
    },
  );

  it('não confunde rota parecida (prefixo só vale em fronteira de segmento)', () => {
    expect(rotaSemBarra('/balcao-extra')).toBe(false);
    expect(rotaSemBarra('/whatsappzinho')).toBe(false);
  });

  it('sem pathname, mostra a barra', () => {
    expect(rotaSemBarra(null)).toBe(false);
    expect(rotaSemBarra(undefined)).toBe(false);
  });
});
