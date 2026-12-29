import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import teto from './cores-fixas.teto.json';

/**
 * Trava do tema escuro (PV-215): conta, por arquivo, as cores fixas sem par no
 * escuro. O teto só cai. Arquivo novo, ou já convertido, tem teto zero.
 *
 * Depois de converter uma tela: `ATUALIZAR_TETO_CORES=1 npx vitest run src/lib/cores-fixas.test.ts`.
 * O comando só baixa o teto; subir exige editar o JSON à mão, e aparece no PR.
 *
 * A conta é por linha: a cor fixa passa quando a mesma linha traz um `dark:` do
 * mesmo tipo (fundo, texto, borda). `text-white` sobre foto ou sobre o menu
 * lateral é legítimo e fica no teto do arquivo. Linha com `tema-claro` é papel,
 * foto ou QR: continua clara no escuro de propósito e não conta.
 */
const raiz = path.resolve(__dirname, '..');
const ARQUIVO_TETO = path.resolve(__dirname, 'cores-fixas.teto.json');

// Desenhos com cor própria (logo e ícones ilustrados) não seguem o tema.
const IGNORADOS = /(^|\/)(Logo|MenuIcons\w+|LegalDocumentShell)\.tsx$/;

const PALETA =
  'red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone';
const COR_FIXA = new RegExp(
  `(?<![\\w-])((?:[\\w-]+(?:\\[[^\\]]*\\])?:)*)(bg|text|border(?:-[trblxy])?|ring|from|via|to|fill|stroke|divide)-(?:(?:${PALETA})-\\d{2,3}|white|black|\\[#[0-9a-fA-F]{3,8}\\])(?![\\w-])`,
  'g',
);
const HEX_SOLTO = /(['"])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\1/g;

export function contarCoresFixas(codigo: string): number {
  let total = 0;
  for (const linha of codigo.split('\n')) {
    if (/(?<![\w-])tema-claro(?![\w-])/.test(linha)) continue;
    total += (linha.match(HEX_SOLTO) ?? []).length;
    for (const [, variantes, tipo] of linha.matchAll(COR_FIXA)) {
      if (variantes.split(':').includes('dark')) continue;
      const temPar = new RegExp(`(?<![\\w-])(?:[\\w-]+:)*dark:(?:[\\w-]+:)*${tipo}-`).test(linha);
      if (!temPar) total++;
    }
  }
  return total;
}

function arquivos(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return arquivos(p);
    return /\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name) ? [p] : [];
  });
}

const contagem: Record<string, number> = {};
for (const p of [...arquivos(path.join(raiz, 'app/(app)')), ...arquivos(path.join(raiz, 'components'))]) {
  const nome = path.relative(raiz, p).replace(/\\/g, '/');
  if (IGNORADOS.test(nome)) continue;
  const n = contarCoresFixas(fs.readFileSync(p, 'utf8'));
  if (n > 0) contagem[nome] = n;
}

describe('contagem de cor fixa', () => {
  it.each([
    ['className="bg-white text-red-700"', 2],
    ['className="hover:bg-amber-100"', 1],
    ['className="bg-[#F2F2F7]"', 1],
    ['color="#ffffff"', 1],
    ['className="bg-white dark:bg-card"', 0],
    ['className="tema-claro rounded-lg bg-white p-3"', 0],
    ['className="bg-red-50 text-red-700 dark:bg-state-danger-bg"', 1],
    ['className="bg-card text-foreground bg-brand-deep border-white-label"', 0],
    ['href="#conteudo-principal"', 0],
  ])('%s: %i', (codigo, esperado) => {
    expect(contarCoresFixas(codigo)).toBe(esperado);
  });
});

describe('cores fixas sem par no escuro', () => {
  const tetos = teto as Record<string, number>;

  if (process.env.ATUALIZAR_TETO_CORES) {
    const primeiro = Object.keys(tetos).length === 0;
    const novo = Object.fromEntries(
      Object.entries(contagem)
        .map(([f, n]): [string, number] => [f, primeiro ? n : Math.min(n, tetos[f] ?? 0)])
        .filter(([, n]) => n > 0)
        .sort(([a], [b]) => a.localeCompare(b)),
    );
    fs.writeFileSync(ARQUIVO_TETO, JSON.stringify(novo, null, 2) + '\n');
    it('teto regravado', () => {});
    return;
  }

  it('nenhum arquivo passa do teto', () => {
    const acima = Object.entries(contagem)
      .filter(([f, n]) => n > (tetos[f] ?? 0))
      .map(([f, n]) => `${f}: ${n} (teto ${tetos[f] ?? 0})`);
    expect(acima, 'use bg-card, text-foreground, state-* ou acrescente o par dark:').toEqual([]);
  });

  it('o teto acompanha a queda', () => {
    const folga = Object.entries(tetos)
      .filter(([f, n]) => n > (contagem[f] ?? 0))
      .map(([f, n]) => `${f}: teto ${n}, atual ${contagem[f] ?? 0}`);
    expect(folga, 'rode com ATUALIZAR_TETO_CORES=1 para baixar').toEqual([]);
  });
});
