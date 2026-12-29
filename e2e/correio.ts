import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { expect } from '@playwright/test';

const CAIXA = 'e2e/.auth/correio.jsonl';

/**
 * Servidor SMTP mínimo: aceita tudo que a API envia e guarda em arquivo, para o teste ler o código que
 * a pessoa receberia por e-mail. Não entrega nada a ninguém. A API precisa apontar para ele
 * (`SMTP_HOST=localhost`, `SMTP_PORT=1026`).
 */
export async function abrirCorreio(porta: number): Promise<Server> {
  mkdirSync('e2e/.auth', { recursive: true });
  writeFileSync(CAIXA, '');

  const servidor = createServer((socket) => {
    let buffer = '';
    let lendoMensagem = false;
    let para: string[] = [];
    const responder = (linha: string) => socket.write(`${linha}\r\n`);
    socket.on('error', () => socket.destroy());
    responder('220 correio e2e');

    socket.on('data', (pedaco) => {
      buffer += pedaco.toString('latin1');
      for (;;) {
        if (lendoMensagem) {
          const fim = buffer.indexOf('\r\n.\r\n');
          if (fim < 0) return;
          appendFileSync(CAIXA, `${JSON.stringify({ para, bruto: buffer.slice(0, fim) })}\n`);
          buffer = buffer.slice(fim + 5);
          lendoMensagem = false;
          para = [];
          responder('250 guardado');
          continue;
        }
        const quebra = buffer.indexOf('\r\n');
        if (quebra < 0) return;
        const comando = buffer.slice(0, quebra);
        buffer = buffer.slice(quebra + 2);
        if (/^DATA/i.test(comando)) {
          lendoMensagem = true;
          responder('354 pode mandar');
        } else if (/^QUIT/i.test(comando)) {
          responder('221 tchau');
          socket.end();
        } else {
          const destino = /^RCPT TO:\s*<([^>]+)>/i.exec(comando);
          if (destino) para.push(destino[1].toLowerCase());
          responder('250 ok');
        }
      }
    });
  });

  await new Promise<void>((ok, falhou) => {
    servidor.once('error', falhou);
    servidor.listen(porta, 'localhost', ok);
  });
  return servidor;
}

/** Texto das partes da mensagem, decodificado (quoted-printable ou base64). */
function texto(bruto: string): string {
  return bruto
    .split(/\r\n--/)
    .map((parte) => {
      const corte = parte.indexOf('\r\n\r\n');
      const cabecalho = parte.slice(0, corte);
      const corpo = parte.slice(corte + 4);
      if (/content-transfer-encoding:\s*base64/i.test(cabecalho)) return Buffer.from(corpo, 'base64').toString('utf8');
      return corpo.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    })
    .join('\n');
}

/** Espera chegar um e-mail com código de 6 dígitos para o endereço e devolve o código. */
export async function codigoRecebido(email: string): Promise<string> {
  let codigo = '';
  await expect
    .poll(
      () => {
        const linhas = existsSync(CAIXA) ? readFileSync(CAIXA, 'utf8').split('\n').filter(Boolean) : [];
        const minhas = linhas.map((l) => JSON.parse(l)).filter((m) => m.para.includes(email.toLowerCase()));
        codigo = minhas.length ? (/ é (\d{6})\./.exec(utf8(texto(minhas.at(-1).bruto)))?.[1] ?? '') : '';
        return codigo;
      },
      { message: `código por e-mail para ${email}. A API está com SMTP_PORT apontando para o correio do teste?` },
    )
    .toMatch(/^\d{6}$/);
  return codigo;
}

/** Desfaz a leitura em latin1 quando a parte era UTF-8. */
function utf8(s: string): string {
  return / é /.test(s) ? s : Buffer.from(s, 'latin1').toString('utf8');
}
