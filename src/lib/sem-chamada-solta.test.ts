import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * PV-194: toda chamada à API passa por `src/hooks/apiHooks/`. Telas e
 * componentes não importam o client de axios direto: assim URL, tipo da
 * resposta e cache ficam num lugar só.
 *
 * Quem pode importar `@/lib/axios` fora dos hooks é a lista abaixo, e cada
 * linha tem o motivo. Entrar na lista é decisão explícita, não atalho.
 */
const PERMITIDOS: Record<string, string> = {
  'app/login/LoginClient.tsx': 'autenticação: migrar exige teste e2e do login (PV-194, pendente)',
  'app/esqueci-senha/EsqueciSenhaClient.tsx': 'autenticação: migrar junto com o login (PV-194, pendente)',
};

const RAIZ = join(process.cwd(), 'src');
const IMPORTA_AXIOS = /from\s+['"]@\/lib\/axios['"]/;

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.(tsx?)$/.test(nome) && !/\.test\.tsx?$/.test(nome) ? [caminho] : [];
  });
}

const rel = (f: string) => relative(RAIZ, f).split(sep).join('/');

describe('nenhuma chamada solta à API fora dos hooks (PV-194)', () => {
  const candidatos = [...arquivos(join(RAIZ, 'app')), ...arquivos(join(RAIZ, 'components'))];

  it('só a lista de permitidos importa o axios em telas e componentes', () => {
    const infratores = candidatos
      .filter((f) => IMPORTA_AXIOS.test(readFileSync(f, 'utf8')))
      .map(rel)
      .filter((f) => !(f in PERMITIDOS));

    expect(infratores).toEqual([]);
  });

  it('a lista de permitidos não guarda arquivo que já migrou (senão ela só cresce)', () => {
    const obsoletos = Object.keys(PERMITIDOS).filter((f) => {
      try {
        return !IMPORTA_AXIOS.test(readFileSync(join(RAIZ, f), 'utf8'));
      } catch {
        return true; // arquivo sumiu
      }
    });

    expect(obsoletos).toEqual([]);
  });
});
