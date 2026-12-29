import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { NODE_COLORS_ESCURO, NODE_TEXT_COLORS_ESCURO } from '@/app/(app)/chatbot-workflows/[id]/node-colors';

/** Lê as cores do globals.css de verdade: mudar a paleta passa por aqui. */
const css = fs
  .readFileSync(path.resolve(__dirname, '../app/globals.css'), 'utf8')
  .replace(/\r\n/g, '\n')
  .replace(/\/\*[\s\S]*?\*\//g, '');

function variaveis(seletor: RegExp): Record<string, string> {
  const corpo = css.match(seletor)?.[1];
  if (!corpo) throw new Error(`bloco não encontrado: ${seletor}`);
  return Object.fromEntries([...corpo.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

const claro = variaveis(/\n:root,\n\.tema-claro \{([\s\S]*?)\n\}/);
const escuro: Record<string, string> = { ...claro, ...variaveis(/\n\.dark \{([\s\S]*?)\n\}/) };

function resolver(vars: Record<string, string>, nome: string): string {
  const valor = vars[nome];
  if (valor === undefined) throw new Error(`variável ausente: --${nome}`);
  const ref = valor.match(/^var\(--([\w-]+)\)$/);
  return ref ? resolver(vars, ref[1]) : valor === 'white' ? '#ffffff' : valor;
}

function luminancia(hex: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`cor não calculável: ${hex}`);
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a: string, b: string): number {
  const [maior, menor] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (maior + 0.05) / (menor + 0.05);
}

const SUPERFICIES = ['background', 'card', 'popover', 'muted'];

// [texto, fundo, mínimo WCAG AA]: 4,5 para texto, 3 para contorno de controle.
const PARES: [string, string, number][] = [
  ...SUPERFICIES.flatMap((fundo): [string, string, number][] => [
    ['foreground', fundo, 4.5],
    ['muted-foreground', fundo, 4.5],
    ['primary', fundo, 4.5],
    ['destructive', fundo, 4.5],
  ]),
  ...['background', 'card', 'popover'].flatMap((fundo): [string, string, number][] => [
    ['input', fundo, 3],
    ['ring', fundo, 3],
  ]),
  ['card-foreground', 'card', 4.5],
  ['popover-foreground', 'popover', 4.5],
  ['secondary-foreground', 'secondary', 4.5],
  ['accent-foreground', 'accent', 4.5],
  ['muted-foreground', 'accent', 4.5],
  ['foreground', 'form-surface', 4.5],
  ['muted-foreground', 'form-surface', 4.5],
  ['primary-foreground', 'primary', 4.5],
  ['primary-foreground', 'primary-hover', 4.5],
  ['destructive-foreground', 'destructive', 4.5],
  ['sidebar-foreground', 'shell', 4.5],
  ...['success', 'warning', 'danger', 'info'].map((e): [string, string, number] => [`state-${e}-fg`, `state-${e}-bg`, 4.5]),
  ...['wa-ink', 'wa-ink-2', 'wa-ink-3'].flatMap((texto): [string, string, number][] =>
    ['card', 'wa-line-2', 'wa-bg'].map((fundo) => [texto, fundo, 4.5]),
  ),
  ['wa-brand-600', 'wa-brand-50', 4.5],
  ['wa-brand-700', 'wa-brand-100', 4.5],
  ['wa-warn', 'wa-warn-bg', 4.5],
  ['wa-blue', 'wa-blue-bg', 4.5],
  ['wa-pink', 'wa-pink-bg', 4.5],
  ['wa-in', 'wa-in-bg', 4.5],
  ['wa-out', 'wa-out-bg', 4.5],
];

describe('tema escuro (PV-215)', () => {
  it.each(PARES)('--%s sobre --%s tem contraste de pelo menos %s', (texto, fundo, minimo) => {
    expect(contraste(resolver(escuro, texto), resolver(escuro, fundo))).toBeGreaterThanOrEqual(minimo);
  });

  it('toda cor do claro tem par no escuro, ou está na lista das que não mudam', () => {
    // Marca, menu lateral (já escuro) e as que apontam para outra variável.
    const naoMudam = (nome: string, valor: string) =>
      nome.startsWith('brand-') || nome.startsWith('sidebar') || nome === 'radius' || valor.startsWith('var(');
    const doEscuro = variaveis(/\n\.dark \{([\s\S]*?)\n\}/);
    const semPar = Object.entries(claro)
      .filter(([nome, valor]) => !(nome in doEscuro) && !naoMudam(nome, valor))
      .map(([nome]) => nome);
    expect(semPar).toEqual([]);
  });

  it('o menu lateral continua com a cor de ação no tema claro', () => {
    expect(claro.shell).toBe(claro.primary);
  });
});

describe('nós do editor de fluxos no escuro', () => {
  it.each(Object.keys(NODE_COLORS_ESCURO))('%s: rótulo no cartão e etiqueta na cor do nó', (tipo) => {
    const cor = NODE_COLORS_ESCURO[tipo];
    expect(contraste(cor, resolver(escuro, 'card'))).toBeGreaterThanOrEqual(4.5);
    expect(contraste(NODE_TEXT_COLORS_ESCURO[tipo], cor)).toBeGreaterThanOrEqual(4.5);
  });
});
