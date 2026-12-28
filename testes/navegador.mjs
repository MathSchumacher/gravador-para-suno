// Testa a extensão de verdade no Chrome instalado, em um perfil temporário, contra uma página
// que imita o player do Suno. Precisa de Chrome, ffmpeg e openssl. Uso: npm run test:navegador
// CHROME e FFMPEG aceitam o caminho do programa, se ele não estiver no PATH. CHROME também aceita
// outro navegador da mesma família, como o Brave.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

const AQUI = import.meta.dirname;
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const FFPROBE = FFMPEG.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1');
const SO = process.env.SO && new RegExp(process.env.SO); // roda só os casos cujo nome combina
const FOTOS = process.env.FOTOS; // pasta opcional para capturas de tela
const OPENSSL = existsSync('C:/Program Files/Git/usr/bin/openssl.exe') ? 'C:/Program Files/Git/usr/bin/openssl.exe' : 'openssl';
const temp = mkdtempSync(join(tmpdir(), 'gravador-suno-'));
const downloads = join(temp, 'downloads');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ músicas de teste
const ffmpeg = (...args) => execFileSync(FFMPEG, ['-v', 'error', '-y', ...args], { maxBuffer: 1 << 28 });
const MP4 = ['-ac', '2', '-ar', '48000', '-c:a', 'aac', '-b:a', '256k', '-movflags', 'frag_keyframe+empty_moov+default_base_moof'];
const varredura = (s, f0, f1, amp) => `aevalsrc='${amp}*sin(2*PI*(${f0}*t+(${f1}-${f0})*t*t/(2*${s})))':s=48000:d=${s}`;
mkdirSync(downloads);
// a: 1,2 s de silêncio, 4 s de som baixo, 0,8 s de silêncio.  b: 6 s de som.  c: silêncio.
ffmpeg('-f', 'lavfi', '-i', `${varredura(4, 300, 3000, 0.2)},adelay=1200,apad=pad_dur=0.8`, ...MP4, join(temp, 'a.mp4'));
ffmpeg('-f', 'lavfi', '-i', varredura(6, 200, 5000, 0.9), ...MP4, join(temp, 'b.mp4'));
ffmpeg('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-t', '4', ...MP4, join(temp, 'c.mp4'));
ffmpeg('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-t', '0.1', join(temp, 'mudo.mp3'));
// Capa larga, vermelha no meio e azul nos lados: o corte quadrado tem de deixar só o vermelho.
ffmpeg('-f', 'lavfi', '-i', 'color=blue:s=1600x800', '-vf', 'drawbox=x=400:w=800:h=800:color=red:t=fill', '-frames:v', '1', join(temp, 'capa.png'));
const FORMATOS = ['jpg', 'webp', 'gif', 'bmp', 'avif', 'png'];
for (const f of FORMATOS.slice(0, -1)) ffmpeg('-i', join(temp, 'capa.png'), '-frames:v', '1', join(temp, `capa.${f}`));
writeFileSync(join(temp, 'quebrada.png'), 'isto não é uma imagem');

const amostras = (arquivo) => {
  const b = ffmpeg('-i', arquivo, '-af', 'pan=mono|c0=c0', '-f', 'f32le', '-ar', '48000', '-');
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length - (b.length % 4)));
};
const etiquetas = (arquivo) =>
  JSON.parse(execFileSync(FFPROBE, ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', arquivo]));

// Semelhança (1 = idêntico) entre um trecho gravado e o original, procurando o alinhamento.
function semelhanca(gravado, de, original, chute, n = 4800) {
  let melhor = [-1, 0];
  for (let d = chute - 2400; d <= chute + 2400; d++) {
    if (d < 0 || d + n > original.length) continue;
    let xy = 0, xx = 0, yy = 0;
    for (let i = 0; i < n; i += 3) {
      const x = gravado[de + i], y = original[d + i];
      xy += x * y; xx += x * x; yy += y * y;
    }
    const c = xy / Math.sqrt(xx * yy || 1);
    if (c > melhor[0]) melhor = [c, d];
  }
  return melhor;
}

// ------------------------------------------------------------------ suno.com de mentira
execFileSync(OPENSSL, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=suno.com', '-keyout', join(temp, 'k.pem'), '-out', join(temp, 'c.pem')], { stdio: 'ignore', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
const servidor = createServer({ key: readFileSync(join(temp, 'k.pem')), cert: readFileSync(join(temp, 'c.pem')) }, (req, res) => {
  const audio = /^\/audio\/([\w.]+)$/.exec(req.url);
  if (audio) return res.end(readFileSync(join(temp, audio[1])));
  // Política rígida, para provar que a extensão não depende das permissões do site.
  res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': "default-src 'self' 'unsafe-inline' blob:; frame-src 'none'; worker-src 'none'" });
  res.end(readFileSync(join(AQUI, 'suno-falso.html')));
});
await new Promise((r) => servidor.listen(0, '127.0.0.1', r));

const perfil = join(temp, 'perfil');
mkdirSync(join(perfil, 'Default'), { recursive: true });
writeFileSync(join(perfil, 'Default/Preferences'), JSON.stringify({ download: { default_directory: downloads, prompt_for_download: false } }));

// A mesma opção que a pessoa liga em brave://flags para poder escolher qualquer pasta.
if (process.env.LIBERAR_PASTAS) writeFileSync(join(perfil, 'Local State'), JSON.stringify({ browser: { enabled_labs_experiments: ['file-system-access-api@1'] } }));

const navegador = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  pipe: true,
  userDataDir: perfil,
  enableExtensions: [resolve(AQUI, '../extensao')],
  defaultViewport: { width: 1100, height: 800 },
  // Com o depurador preso ao service worker, o antigo não morre quando a extensão é recarregada, e o
  // novo fica sem acesso às APIs ("No SW"). No uso normal não há depurador nele.
  targetFilter: (alvo) => alvo.type() !== 'service_worker',
  args: [
    `--host-resolver-rules=MAP suno.com 127.0.0.1:${servidor.address().port}`,
    '--ignore-certificate-errors',
    '--mute-audio',
    '--no-first-run',
  ],
});

// ------------------------------------------------------------------ painel (shadow root fechado)
async function painel(pagina) {
  const cdp = (pagina.cdpTeste ??= await pagina.createCDPSession());
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  const achar = (no, teste) => [
    ...(teste(no) ? [no] : []),
    ...[...(no.shadowRoots || []), ...(no.children || [])].flatMap((f) => achar(f, teste)),
  ];
  const atributos = (no) => Object.fromEntries((no.attributes || []).reduce((l, v, i, a) => (i % 2 ? l : [...l, [v, a[i + 1]]]), []));
  const hospede = achar(root, (n) => atributos(n).id === 'gravador-para-suno')[0];
  if (!hospede) return null;
  const visivel = !('hidden' in atributos(hospede));
  const botoes = [];
  let texto = '';
  let chave;
  (function andar(no) {
    if (['STYLE', 'IFRAME'].includes(no.nodeName) || atributos(no).role === 'status') return;
    if (no.nodeName === 'BUTTON') botoes.push({ id: no.nodeId, rotulo: atributos(no)['aria-label'] || no.children?.[0]?.nodeValue || '' });
    if (atributos(no).role === 'switch') chave = no.nodeId;
    if (no.nodeType === 3) texto += `${no.nodeValue} | `;
    for (const f of [...(no.shadowRoots || []), ...(no.children || [])]) andar(f);
  })(hospede);
  return { cdp, visivel, texto, botoes, chave };
}
async function ate(pagina, trecho, prazo = 9000) {
  const limite = Date.now() + prazo;
  let p;
  do {
    p = await painel(pagina);
    if (trecho === null ? p && !p.visivel : p?.visivel && p.texto.includes(trecho)) return p;
    await espera(80);
  } while (Date.now() < limite);
  throw new Error(`Esperava "${trecho}" no painel, mas havia: ${p?.visivel} ${p?.texto}`);
}
async function clicar(pagina, rotulo) {
  let model;
  for (let i = 0; !model; i++) {
    const p = await painel(pagina);
    const alvo = p.botoes.find((b) => b.rotulo.startsWith(rotulo));
    assert.ok(alvo, `botão "${rotulo}" não encontrado em ${p.botoes.map((b) => b.rotulo)}`);
    // O painel pode redesenhar entre achar o botão e medir a posição dele.
    ({ model } = await p.cdp.send('DOM.getBoxModel', { nodeId: alvo.id }).catch((erro) => {
      if (i === 5) throw erro;
      return {};
    }));
  }
  const [x1, y1, , , x2, y2] = model.border;
  await pagina.mouse.click((x1 + x2) / 2, (y1 + y2) / 2);
}
// Roda no mundo isolado do painel, onde a página do Suno não alcança.
async function noPainel(pagina, funcao) {
  const cdp = await pagina.createCDPSession();
  const mundos = [];
  cdp.on('Runtime.executionContextCreated', ({ context }) => mundos.push(context));
  await cdp.send('Runtime.enable');
  const mundo = mundos.find((c) => c.auxData.type === 'isolated' && c.origin.startsWith('chrome-extension://'));
  const r = await cdp.send('Runtime.evaluate', { contextId: mundo.id, expression: `(${funcao})()`, awaitPromise: true, returnByValue: true });
  await cdp.detach();
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
const foto = async (pagina, nome) => FOTOS && pagina.screenshot({ path: join(FOTOS, `${nome}.png`) });
const salvos = () => (existsSync(join(downloads, 'Suno')) ? readdirSync(join(downloads, 'Suno')).filter((n) => n.endsWith('.mp3')).sort() : []);

let falhas = 0;
async function caso(nome, corpo) {
  if (SO && !SO.test(nome)) return;
  const t = Date.now();
  try {
    await corpo();
    console.log(`ok     ${nome} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
  } catch (erro) {
    falhas++;
    console.log(`FALHOU ${nome}\n       ${erro.message}`);
  }
}

// ------------------------------------------------------------------ casos
try {
  await espera(500);
  // Ligado desde o começo, como em quem instala a extensão. Ligar também mexe nas extensões: feito
  // logo antes de recarregar, deixa o segundo plano novo sem acesso às APIs.
  const ajustes = await navegador.newPage();
  await ajustes.goto('chrome://extensions');
  await ajustes.evaluate(() => chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }));
  await espera(500);
  const pagina = await navegador.newPage();
  await ajustes.close();
  const erros = [];
  pagina.on('pageerror', (e) => erros.push(e.message));
  pagina.on('dialog', (d) => d.accept());
  await pagina.goto('https://suno.com/library');
  // O Brave vem com a escolha de pasta desligada.
  const temEscolha = await pagina.evaluate(() => 'showDirectoryPicker' in window);
  console.log(`${await navegador.version()}, ${temEscolha ? 'com' : 'sem'} escolha de pasta`);

  await caso('só pergunta na página de criação, inclusive sem recarregar', async () => {
    await espera(400);
    assert.equal((await painel(pagina)).visivel, false);
    await pagina.click('#ir-criar');
    await ate(pagina, 'Deseja gravar?');
    await pagina.click('#ir-biblioteca');
    await ate(pagina, null);
    await pagina.click('#ir-criar');
    await ate(pagina, 'Deseja gravar?');
    await foto(pagina, '1-pergunta');
  });

  await caso('Não: some e não grava', async () => {
    await clicar(pagina, 'Não');
    await ate(pagina, null);
    await pagina.click('#musica-1');
    await espera(900);
    assert.equal((await painel(pagina)).visivel, false);
    await pagina.click('#alternar');
  });

  await caso('Sim: espera o play, grava e para no pause, com o volume do site em 10%', async () => {
    await pagina.goto('https://suno.com/create?wid=default');
    await ate(pagina, 'Deseja gravar?');
    await clicar(pagina, 'Sim');
    await ate(pagina, 'Esperando o play');
    await foto(pagina, '2-esperando');
    await espera(600);
    await ate(pagina, 'Esperando o play');
    await pagina.evaluate(() => (document.getElementById('active-audio-play').volume = 0.1));
    await pagina.click('#musica-1');
    await ate(pagina, 'Pause a música para terminar');
    await espera(3000);
    await foto(pagina, '3-gravando');
    await pagina.click('#alternar');
    await ate(pagina, 'Gravação pronta');
    await foto(pagina, '4-pronta');
  });

  await caso('Baixar: salva em Downloads/Suno sem abrir janela, com o título certo', async () => {
    await clicar(pagina, 'Baixar');
    await ate(pagina, 'Salva em Downloads › Suno');
    await foto(pagina, '5-salva');
    assert.deepEqual(salvos(), ['Watch Your Seven.mp3']);
    const { format, streams } = etiquetas(join(downloads, 'Suno/Watch Your Seven.mp3'));
    assert.equal(format.tags.title, 'Watch Your Seven');
    assert.equal(format.tags.artist, 'artista de teste');
    assert.equal(streams[0].codec_name, 'mp3');
    assert.equal(+streams[0].bit_rate, 320000);
    assert.equal(+streams[0].sample_rate, 48000);
    assert.equal(streams[0].channels, 2);
  });

  await caso('O som gravado é igual ao original, desde o começo e sem falhas', async () => {
    const gravado = amostras(join(downloads, 'Suno/Watch Your Seven.mp3'));
    const original = amostras(join(temp, 'b.mp4'));
    const [c0, d0] = semelhanca(gravado, 2400, original, 2400);
    assert.ok(c0 > 0.99, `começo: ${c0}`);
    assert.ok(Math.abs(d0 - 2400) < 2400, `o começo da música foi perdido: ${d0 - 2400} amostras`);
    let pior = 1;
    const desvio = d0 - 2400;
    for (let de = 7200; de + 7200 < gravado.length; de += 4800) {
      let xy = 0, xx = 0, yy = 0;
      for (let i = 0; i < 4800; i++) {
        const x = gravado[de + i], y = original[de + desvio + i];
        xy += x * y; xx += x * x; yy += y * y;
      }
      pior = Math.min(pior, xy / Math.sqrt(xx * yy));
    }
    assert.ok(pior > 0.99, `pior trecho: ${pior}`);
    console.log(`       deslocamento de ${desvio} amostras, pior trecho ${pior.toFixed(5)}, ${(gravado.length / 48000).toFixed(2)} s`);
  });

  await caso('Fim natural: para sozinho, corta o silêncio, sobe o volume e ignora a próxima', async () => {
    await clicar(pagina, 'Gravar outra');
    await ate(pagina, 'Esperando o play');
    await pagina.click('#musica-0');
    await ate(pagina, 'Gravando');
    await ate(pagina, 'Gravações prontas', 12000);
    await clicar(pagina, 'Baixar: Watch');
    await ate(pagina, 'Baixar de novo');
    for (let i = 0; i < 40 && salvos().length < 2; i++) await espera(100);
    const nome = salvos().find((n) => n.includes('(1)'));
    assert.ok(nome, `sem cópia numerada: ${salvos()}`);
    const som = amostras(join(downloads, 'Suno', nome));
    const duracao = som.length / 48000;
    assert.ok(duracao > 3.95 && duracao < 4.35, `4 s de som viraram ${duracao} s`);
    let pico = 0;
    for (const v of som) pico = Math.max(pico, Math.abs(v));
    const picoDb = 20 * Math.log10(pico);
    assert.ok(picoDb > -1.6 && picoDb < -0.2, `pico em ${picoDb} dB`);
    console.log(`       ${duracao.toFixed(2)} s, pico ${picoDb.toFixed(2)} dB (original: -14 dB)`);
    // O aviso chega um pouco depois do arquivo e empurra os botões. O próximo caso clica neles.
    for (let i = 0; i < 40 && (await painel(pagina)).texto.split('Salva em').length < 3; i++) await espera(100);
    await pagina.evaluate(() => document.getElementById('active-audio-play').pause());
  });

  await caso('Capa: escolhe a imagem, mostra a miniatura e grava dentro do MP3', async () => {
    const enviar = async (arquivo, botao = 'Trocar capa') => {
      const cdp = await pagina.createCDPSession();
      await cdp.send('Page.enable');
      await cdp.send('Page.setInterceptFileChooserDialog', { enabled: true });
      const abriu = new Promise((ok, erro) => {
        cdp.once('Page.fileChooserOpened', ok);
        setTimeout(() => erro(new Error('a escolha de imagem não abriu')), 5000);
      });
      const [{ backendNodeId }] = await Promise.all([abriu, clicar(pagina, botao)]);
      // A pessoa demora para escolher, e a limpeza de memória do navegador não pode perder o campo.
      await cdp.send('HeapProfiler.collectGarbage');
      await cdp.send('DOM.setFileInputFiles', { backendNodeId, files: [join(temp, arquivo)] });
      await cdp.detach();
    };
    for (const [i, formato] of FORMATOS.entries()) {
      await enviar('quebrada.png', i ? 'Trocar capa' : 'Adicionar capa');
      await ate(pagina, 'Não consegui abrir essa imagem');
      await enviar(`capa.${formato}`, i ? 'Trocar capa' : 'Adicionar capa');
      for (let n = 0; (await painel(pagina)).texto.includes('Não consegui abrir'); n++) {
        assert.ok(n < 40, `a capa em ${formato} foi recusada`);
        await espera(80);
      }
    }
    await ate(pagina, 'Trocar capa');
    await foto(pagina, '6-capa');
    const antes = salvos();
    await clicar(pagina, 'Baixar: Watch');
    for (let i = 0; i < 40 && salvos().length === antes.length; i++) await espera(100);
    const novo = salvos().find((n) => !antes.includes(n));
    assert.ok(novo, 'o botão Baixar não voltou depois da capa');
    const { format, streams } = etiquetas(join(downloads, 'Suno', novo));
    const imagem = streams.find((s) => s.codec_type === 'video');
    assert.equal(format.tags.title, 'Watch Your Seven');
    assert.equal(streams.find((s) => s.codec_type === 'audio').codec_name, 'mp3');
    assert.equal(imagem?.codec_name, 'mjpeg');
    assert.equal(imagem.disposition.attached_pic, 1);
    assert.deepEqual([imagem.width, imagem.height], [800, 800]);
    const pixels = ffmpeg('-i', join(downloads, 'Suno', novo), '-map', '0:v', '-vf', 'scale=2:2', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-');
    for (let i = 0; i < 12; i += 3) assert.ok(pixels[i] > 200 && pixels[i + 2] < 60, `cor errada: ${[...pixels]}`);
    await ate(pagina, 'Baixar de novo');
  });

  await caso('Trocar de música no meio: fecha a gravação com o título da primeira', async () => {
    await clicar(pagina, 'Gravar outra');
    await ate(pagina, 'Esperando o play');
    await pagina.click('#musica-2');
    await ate(pagina, 'Gravando');
    await espera(1500);
    await pagina.click('#musica-3');
    const p = await ate(pagina, 'Gravações prontas');
    assert.ok(p.texto.includes('\\ | '), p.texto);
    const antes = salvos().length;
    await clicar(pagina, 'Baixar: \\');
    for (let i = 0; i < 40 && salvos().length === antes; i++) await espera(100);
    const nome = salvos().find((n) => /^Suno \d{4}-\d\d-\d\d \d\dh\d\d\.mp3$/.test(n));
    assert.ok(nome, `nome inesperado: ${salvos()}`);
    assert.equal(etiquetas(join(downloads, 'Suno', nome)).format.tags.title, '\\');
    await foto(pagina, '7-lista');
    await pagina.evaluate(() => document.getElementById('active-audio-play').pause());
  });

  await caso('Só silêncio: avisa em vez de entregar um arquivo vazio', async () => {
    await clicar(pagina, 'Gravar outra');
    await ate(pagina, 'Esperando o play');
    await pagina.click('#musica-3');
    await ate(pagina, 'Gravando');
    await espera(900);
    await pagina.click('#alternar');
    await ate(pagina, 'Só veio silêncio');
    await foto(pagina, '7-silencio');
  });

  await caso('Espaço em um botão do painel não aciona o player', async () => {
    const antes = await pagina.evaluate(() => document.getElementById('active-audio-play').paused);
    await clicar(pagina, 'Minimizar');
    await ate(pagina, 'Não deu para gravar');
    await foto(pagina, '8-minimizado');
    await clicar(pagina, 'Não deu para gravar');
    await clicar(pagina, 'Tentar de novo');
    const p = await ate(pagina, 'Esperando o play');
    await p.cdp.send('DOM.focus', { nodeId: p.botoes.find((b) => b.rotulo === 'Cancelar').id });
    await pagina.keyboard.press('Space');
    await ate(pagina, 'Gravações prontas');
    assert.equal(await pagina.evaluate(() => document.getElementById('active-audio-play').paused), antes);
  });

  // O navegador não deixa um teste responder à janela de escolha de pasta. Aqui a pasta chega por
  // outro caminho, e o resto do trajeto é o real.
  const id = [...(await navegador.extensions()).keys()][0];
  const opcoes = await navegador.newPage();
  await opcoes.goto(`chrome-extension://${id}/janela/janela.html`);
  const nomeNaJanela = (texto) => opcoes.waitForFunction((t) => document.getElementById('nome').textContent === t, { timeout: 6000 }, texto);

  const abrirCriacao = async () => {
    await pagina.bringToFront();
    await pagina.goto('https://suno.com/create');
    await ate(pagina, 'Deseja gravar?');
  };
  const pausado = () => pagina.evaluate(() => document.getElementById('active-audio-play').paused);

  await caso('Começou no meio: "Gravar do início" recomeça sozinho e pega a música desde o começo', async () => {
    await abrirCriacao();
    await pagina.click('#musica-1');
    await espera(1900);
    await clicar(pagina, 'Sim');
    await ate(pagina, 'A música que já está tocando não entra');
    await foto(pagina, '20-ja-tocando');
    await pagina.click('#alternar');
    await ate(pagina, 'Dê play na música');
    await pagina.click('#alternar');
    await ate(pagina, 'Começou em 0:0');
    await foto(pagina, '21-no-meio');
    await clicar(pagina, 'Gravar do início');
    await ate(pagina, 'Pause a música para terminar');
    await espera(2200);
    const p = await ate(pagina, 'Gravando');
    assert.ok(!p.texto.includes('Começou em'), p.texto);
    await pagina.click('#alternar');
    await ate(pagina, 'Gravação pronta');
    const antes = salvos();
    await clicar(pagina, 'Baixar: Watch');
    await ate(pagina, 'Baixar de novo');
    for (let i = 0; i < 40 && salvos().length === antes.length; i++) await espera(100);
    const gravado = amostras(join(downloads, 'Suno', salvos().find((n) => !antes.includes(n))));
    const [c, d] = semelhanca(gravado, 2400, amostras(join(temp, 'b.mp4')), 2400);
    assert.ok(c > 0.99 && Math.abs(d - 2400) < 2400, `não veio do começo: semelhança ${c}, deslocamento ${d - 2400}`);
    console.log(`       semelhança ${c.toFixed(4)}, deslocamento de ${d - 2400} amostras, ${(gravado.length / 48000).toFixed(2)} s`);
  });

  await caso('Descartar: volta a esperar o play, sem erro, e a próxima gravação funciona', async () => {
    await abrirCriacao();
    await clicar(pagina, 'Sim');
    await ate(pagina, 'Esperando o play');
    await pagina.click('#musica-1');
    await ate(pagina, 'Pause a música');
    await espera(500);
    await clicar(pagina, 'Descartar');
    await ate(pagina, 'Esperando o play');
    await pagina.click('#musica-2');
    await ate(pagina, 'Pause a música');
    await espera(900);
    await pagina.click('#alternar');
    const p = await ate(pagina, 'Gravação pronta');
    assert.ok(p.texto.includes('\\ | ') && !p.texto.includes('Não deu'), p.texto);
  });

  await caso('Pausar no fim: grava, para sozinho e segura a próxima música da fila', async () => {
    await abrirCriacao();
    await clicar(pagina, 'Sim');
    const p = await ate(pagina, 'Pausar o Suno quando a música terminar');
    const chave = await p.cdp.send('DOM.getBoxModel', { nodeId: p.chave });
    await pagina.mouse.click(chave.model.border[0] + 10, chave.model.border[1] + 10);
    await foto(pagina, '22-pausar-no-fim');
    await pagina.click('#musica-0');
    await ate(pagina, 'Gravando');
    await ate(pagina, 'Gravação pronta', 12000);
    for (let i = 0; i < 40 && (await pagina.evaluate(() => atual)) !== 1; i++) await espera(100);
    await espera(1500);
    assert.equal(await pausado(), true);
    assert.ok((await pagina.evaluate(() => document.getElementById('active-audio-play').currentTime)) < 0.6);
    // Quem voltar e der play de novo ouve normalmente.
    await pagina.click('#alternar');
    await espera(900);
    assert.equal(await pausado(), false);
    await pagina.click('#alternar');
  });

  await caso('Repetir ligado: termina quando a música volta ao início e pausa o Suno', async () => {
    await abrirCriacao();
    await clicar(pagina, 'Sim');
    const p = await ate(pagina, 'Pausar o Suno quando a música terminar');
    if (!(await opcoes.evaluate(async () => (await chrome.storage.local.get('pausarNoFim')).pausarNoFim))) {
      const chave = await p.cdp.send('DOM.getBoxModel', { nodeId: p.chave });
      await pagina.mouse.click(chave.model.border[0] + 10, chave.model.border[1] + 10);
    }
    await pagina.evaluate(() => (document.getElementById('active-audio-play').loop = true));
    await pagina.click('#musica-1');
    await ate(pagina, 'Gravando');
    await pagina.evaluate(() => {
      const player = document.getElementById('active-audio-play');
      player.currentTime = player.duration - 2;
    });
    await ate(pagina, 'Gravação pronta', 12000);
    await espera(700);
    assert.equal(await pausado(), true);
    assert.ok((await pagina.evaluate(() => document.getElementById('active-audio-play').currentTime)) < 1);
  });

  await caso('Clicar no ícone abre a interface, que mostra a pasta, as opções e inicia a gravação', async () => {
    await abrirCriacao();
    await clicar(pagina, 'Não');
    await ate(pagina, null);
    // Espera a janela do ícone depois de `acao`, já com o estado da aba do Suno.
    const abrir = async (acao) => {
      const chegou = navegador.waitForTarget((t) => t.type() === 'page' && t.url().endsWith('janela.html') && t !== opcoes.target(), { timeout: 5000 });
      await acao();
      const janela = await (await chegou).asPage();
      await janela.waitForFunction(() => !document.getElementById('gravacao').hidden, { timeout: 5000 });
      return janela;
    };
    const peloIcone = () => opcoes.evaluate(() => chrome.action.openPopup());
    const ver = (janela) => janela.evaluate(() => ({ texto: document.body.innerText, altura: document.body.offsetHeight }));
    const apertar = (janela, rotulo) => janela.evaluate((r) => [...document.querySelectorAll('button')].find((b) => b.textContent === r).click(), rotulo);

    let janela = await abrir(peloIcone);
    let v = await ver(janela);
    for (const t of ['Pronto para gravar', 'Gravar a próxima música', 'Pasta dos MP3', 'Pausar o Suno quando a música terminar']) assert.ok(v.texto.includes(t), v.texto);
    assert.ok(v.altura <= 600, `a janela tem ${v.altura} px e o Chrome mostra até 600`);
    const antes = await janela.$eval('#pausar', (n) => n.checked);
    await janela.evaluate(() => document.getElementById('pausar').click());
    await espera(200);
    assert.equal(await opcoes.evaluate(async () => (await chrome.storage.local.get('pausarNoFim')).pausarNoFim), !antes);
    if (FOTOS) await janela.screenshot({ path: join(FOTOS, '23-janela.png') });
    await apertar(janela, 'Gravar a próxima música');
    await ate(pagina, 'Esperando o play');

    await pagina.click('#musica-1');
    await ate(pagina, 'Pause a música');
    await espera(900);
    await pagina.click('#alternar');
    await ate(pagina, 'Gravação pronta');

    // Painel fechado com um MP3 esperando: a janela leva de volta a ele, mesmo a partir de outra aba.
    await clicar(pagina, 'Fechar');
    await ate(pagina, null);
    const outra = await navegador.newPage();
    await outra.bringToFront();
    janela = await abrir(peloIcone);
    v = await ver(janela);
    assert.ok(v.texto.includes('1 gravação na página') && v.altura <= 600, JSON.stringify(v));
    if (FOTOS) await janela.screenshot({ path: join(FOTOS, '24-janela-pronta.png') });
    await apertar(janela, 'Ver gravações');
    await ate(pagina, 'Gravação pronta');
    assert.match(await opcoes.evaluate(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]?.url || ''), /^https:\/\/suno\.com/);
    await outra.close();
  });

  await caso('Trocar pasta no painel: escolhe sem sair da página, salva nela e pede a permissão quando falta', async () => {
    await abrirCriacao();
    await clicar(pagina, 'Sim');
    await ate(pagina, 'Esperando o play');
    await pagina.click('#musica-1');
    await ate(pagina, 'Pause a música');
    await espera(900);
    await pagina.click('#alternar');
    await ate(pagina, 'Gravação pronta');
    const abas = (await navegador.pages()).length;

    // 1. O clique no painel abre mesmo a janela do Windows. Sem tela, o Chrome a fecha na hora.
    if (temEscolha) await noPainel(pagina, () => {
      globalThis.abrirDeVerdade = globalThis.showDirectoryPicker;
      globalThis.showDirectoryPicker = (o) => abrirDeVerdade(o).catch((e) => {
        globalThis.resposta = e.name;
        throw e;
      });
    });
    if (temEscolha) {
      await clicar(pagina, 'Trocar pasta');
      for (let i = 0; i < 40 && !(await noPainel(pagina, () => globalThis.resposta)); i++) await espera(100);
      assert.equal(await noPainel(pagina, () => globalThis.resposta), 'AbortError');
      assert.ok(!(await painel(pagina)).texto.includes('não abriu'));
    }

    // 2. Com uma pasta escolhida, o MP3 cai nela e nenhuma aba ou janela da extensão é aberta.
    await noPainel(pagina, () => {
      globalThis.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Do Painel', { create: true });
    });
    await clicar(pagina, 'Trocar pasta');
    await ate(pagina, 'Do Painel');
    await foto(pagina, '25-pasta-no-painel');
    const antes = salvos().length;
    await clicar(pagina, 'Baixar: Watch');
    await ate(pagina, 'Salva em Do Painel');
    await clicar(pagina, 'Baixar de novo: Watch');
    const naPasta = () => noPainel(pagina, async () => {
      const lista = [];
      for await (const [nome, arquivo] of await (await navigator.storage.getDirectory()).getDirectoryHandle('Do Painel')) lista.push([nome, (await arquivo.getFile()).size]);
      return lista.sort();
    });
    for (let i = 0; i < 40 && (await naPasta()).filter(([n]) => n.endsWith('.mp3')).length < 2; i++) await espera(100);
    await ate(pagina, 'Baixar de novo');
    const lista = await naPasta();
    assert.deepEqual(lista.map(([n]) => n), ['Watch Your Seven (1).mp3', 'Watch Your Seven.mp3']);
    assert.ok(lista.every(([, bytes]) => bytes > 20000), JSON.stringify(lista));
    assert.equal(salvos().length, antes);
    assert.equal((await navegador.pages()).length, abas);

    // 3. A janela do ícone mostra a mesma pasta.
    await opcoes.reload();
    await nomeNaJanela('Do Painel');
    await foto(opcoes, '9-opcoes');

    // 4. Permissão vencida: Baixar pede de novo. Recusada, avisa e salva em Downloads.
    await noPainel(pagina, () => {
      Object.assign(globalThis, { resposta: 'denied', pedidos: 0 });
      FileSystemHandle.prototype.requestPermission = async () => {
        globalThis.pedidos++;
        return resposta;
      };
    });
    await pagina.bringToFront();
    await clicar(pagina, 'Baixar de novo: Watch');
    await ate(pagina, 'porque o acesso à pasta Do Painel não foi liberado');
    assert.equal(salvos().length, antes + 1);
    await foto(pagina, '12-sem-permissao');
    await noPainel(pagina, () => (globalThis.resposta = 'granted'));
    await clicar(pagina, 'Baixar de novo: Watch');
    await ate(pagina, 'Salva em Do Painel');
    assert.equal(await noPainel(pagina, () => pedidos), 2);
    assert.equal(salvos().length, antes + 1);

    // 5. Pasta apagada: avisa e salva em Downloads.
    await noPainel(pagina, async () => (await navigator.storage.getDirectory()).removeEntry('Do Painel', { recursive: true }));
    await clicar(pagina, 'Baixar de novo: Watch');
    await ate(pagina, 'porque a pasta Do Painel não está acessível');
    assert.equal(salvos().length, antes + 2);

    // 6. "Usar Downloads" na janela do ícone vale também para o painel.
    await opcoes.evaluate(() => document.getElementById('padrao').click());
    await ate(pagina, 'Downloads › Suno | Trocar pasta');
    await nomeNaJanela('Downloads › Suno');
  });

  await caso('Trocar pasta pela janela do ícone: leva à aba do Suno e abre a escolha lá', async () => {
    await abrirCriacao();
    await clicar(pagina, 'Não');
    await ate(pagina, null);
    if (temEscolha) await noPainel(pagina, () => {
      const abrirDeVerdade = globalThis.showDirectoryPicker;
      globalThis.showDirectoryPicker = (o) => abrirDeVerdade(o).catch((e) => {
        globalThis.resposta = `${document.visibilityState} ${e.name}`;
        throw e;
      });
    });
    const outra = await navegador.newPage();
    await outra.bringToFront();
    const chegou = navegador.waitForTarget((t) => t.type() === 'page' && t.url().endsWith('janela.html') && t !== opcoes.target(), { timeout: 5000 });
    await opcoes.evaluate(() => chrome.action.openPopup());
    const janela = await (await chegou).asPage();
    await janela.waitForSelector('#escolher', { visible: true, timeout: 5000 });
    await janela.click('#escolher');
    if (temEscolha) {
      await ate(pagina, 'Trocar pasta');
      for (let i = 0; i < 40 && !(await noPainel(pagina, () => globalThis.resposta)); i++) await espera(100);
      // Sem tela, o Chrome fecha a escolha na hora. Sem o clique, o erro seria SecurityError.
      assert.equal(await noPainel(pagina, () => globalThis.resposta), 'visible AbortError');
    } else {
      await ate(pagina, 'Libere a escolha de pasta no Brave');
    }
    await outra.close();
  });

  await caso('Clique não se perde se o painel mudar enquanto o botão do mouse está apertado', async () => {
    await abrirCriacao();
    const { cdp, botoes } = await painel(pagina);
    const { model } = await cdp.send('DOM.getBoxModel', { nodeId: botoes.find((b) => b.rotulo === 'Sim').id });
    await pagina.mouse.move(model.border[0] + 20, model.border[1] + 15);
    await pagina.mouse.down();
    await opcoes.evaluate(async () => chrome.storage.local.set({ pausarNoFim: !(await chrome.storage.local.get('pausarNoFim')).pausarNoFim }));
    await espera(200);
    await pagina.mouse.up();
    await ate(pagina, 'Esperando o play', 3000);
  });

  await caso('Arrastar: leva o painel e a pílula para onde soltar, sem sair da tela, e lembra o lugar', async () => {
    await abrirCriacao();
    const onde = () => pagina.evaluate(() => {
      const r = document.getElementById('gravador-para-suno').getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), l: Math.round(r.width), a: Math.round(r.height), L: innerWidth, A: innerHeight };
    });
    const dentro = (r) => assert.ok(r.x >= 8 && r.y >= 8 && r.x + r.l <= r.L - 8 && r.y + r.a <= r.A - 8, JSON.stringify(r));
    const arrastar = async (x1, y1, x2, y2) => {
      await pagina.mouse.move(x1, y1);
      await pagina.mouse.down();
      await pagina.mouse.move((x1 + x2) / 2, (y1 + y2) / 2, { steps: 4 });
      await pagina.mouse.move(x2, y2, { steps: 4 });
      await pagina.mouse.up();
      await espera(80);
    };
    await clicar(pagina, 'Sim');
    await ate(pagina, 'Esperando o play');
    await pagina.click('#musica-1');
    await ate(pagina, 'Gravando');

    // Durante a gravação, pelo topo do painel. O lugar vale para as próximas etapas e tamanhos.
    let r = await onde();
    dentro(r);
    await arrastar(r.x + 60, r.y + 20, 160, 220);
    r = await onde();
    assert.deepEqual([r.x, r.y], [100, 200]);
    await foto(pagina, '31-arrastado');
    await clicar(pagina, 'Minimizar');
    await espera(100);
    r = await onde();
    assert.ok(r.a < 60 && r.x === 100, JSON.stringify(r));

    // A pílula: soltar depois de arrastar não abre o painel, mas um clique simples abre.
    await arrastar(r.x + 20, r.y + 20, 900, 5);
    r = await onde();
    assert.ok(r.a < 60 && r.y === 8, JSON.stringify(r));
    dentro(r);
    await foto(pagina, '32-pilula-arrastada');
    await pagina.mouse.click(r.x + 20, r.y + 20);
    await ate(pagina, 'Pause a música');
    await espera(100);
    dentro(await onde());

    // Jogado para fora da tela, ele para na borda. Ao crescer ou ao encolher a janela, continua à vista.
    r = await onde();
    await arrastar(r.x + 60, r.y + 20, 1099, 799);
    dentro(await onde());
    await pagina.click('#alternar');
    await ate(pagina, 'Gravação pronta');
    await espera(100);
    dentro(await onde());
    await pagina.setViewport({ width: 700, height: 620 });
    await espera(200);
    dentro(await onde());
    await pagina.setViewport({ width: 1100, height: 800 });
    await espera(200);
    r = await onde();
    await arrastar(r.x + 60, r.y + 20, 260, 120);
    const antes = await onde();
    await clicar(pagina, 'Gravar outra'); // os botões seguem funcionando no lugar novo
    await ate(pagina, 'Esperando o play');

    await abrirCriacao();
    await espera(200);
    r = await onde();
    assert.deepEqual([r.x, r.y], [antes.x, antes.y]);
    await opcoes.evaluate(() => chrome.storage.local.remove('lugar'));
  });

  // Fora do Brave, falta só a função. A identificação do navegador também é simulada.
  const semEscolha = () => {
    globalThis.showDirectoryPicker = undefined;
    Object.defineProperty(Navigator.prototype, 'userAgentData', { configurable: true, value: { brands: [{ brand: 'Brave', version: '159' }] } });
  };
  await caso('Brave sem escolha de pasta: mostra como liberar, ou digita uma pasta de Downloads', async () => {
    await abrirCriacao();
    await noPainel(pagina, semEscolha);
    await clicar(pagina, 'Sim');
    await ate(pagina, 'Esperando o play');
    await pagina.click('#musica-1');
    await ate(pagina, 'Pause a música');
    await espera(900);
    await pagina.click('#alternar');
    await ate(pagina, 'Gravação pronta');
    const { keyboard } = pagina;
    const digitar = async (texto) => {
      await keyboard.down('Control');
      await keyboard.press('a');
      await keyboard.up('Control');
      await keyboard.type(texto);
      await keyboard.press('Enter');
    };
    await clicar(pagina, 'Trocar pasta');
    await ate(pagina, 'Libere a escolha de pasta no Brave');
    await foto(pagina, '30-liberar-no-brave');
    await clicar(pagina, 'Abrir a opção');
    const flags = await (await navegador.waitForTarget((x) => /:\/\/flags/.test(x.url()), { timeout: 5000 })).page();
    if (!temEscolha) {
      // Segue o passo a passo até onde dá sem reiniciar, para garantir que os nomes da página batem.
      await espera(1000);
      const lido = await flags.evaluate(() => {
        const achar = (raiz, teste) => {
          for (const n of raiz.querySelectorAll('*')) {
            if (teste(n)) return n;
            const f = n.shadowRoot && achar(n.shadowRoot, teste);
            if (f) return f;
          }
        };
        // A lista cujo bloco mais próximo com um "#nome" é o desta opção.
        const lista = achar(document, (n) => {
          if (n.tagName !== 'SELECT') return false;
          for (let pai = n; pai; pai = pai.parentNode || pai.host) {
            if (pai.textContent?.includes('#')) return pai.textContent.includes('#file-system-access-api');
          }
          return false;
        });
        const opcoes = lista && [...lista.options].map((o) => o.textContent.trim());
        if (lista) {
          lista.selectedIndex = opcoes.indexOf('Enabled');
          lista.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
        }
        return { opcoes };
      });
      await espera(800);
      const reiniciar = await flags.evaluate(() => {
        const textos = [];
        (function andar(raiz) {
          for (const n of raiz.querySelectorAll('*')) {
            if (n.shadowRoot) andar(n.shadowRoot);
            if (/^(BUTTON|CR-BUTTON)$/.test(n.tagName)) textos.push(n.textContent.trim());
          }
        })(document);
        return textos;
      });
      if (FOTOS) await flags.screenshot({ path: join(FOTOS, '31-opcao-do-brave.png') });
      assert.ok(lido.opcoes?.includes('Enabled'), JSON.stringify(lido));
      if ((await flags.evaluate(() => navigator.language)).startsWith('pt')) assert.ok(reiniciar.includes('Reiniciar'), JSON.stringify(reiniciar));
    }
    await flags.close();
    await pagina.bringToFront();

    // O campo já abre com o cursor nele.
    await clicar(pagina, 'Usar uma pasta de Downloads');
    await ate(pagina, 'Pasta dentro de Downloads');
    await foto(pagina, '27-pasta-digitada');
    await digitar('C:\\Músicas');
    await ate(pagina, 'Escreva só o nome de uma pasta dentro de Downloads');
    await foto(pagina, '28-pasta-invalida');
    await digitar('Minhas Músicas/Suno');
    await ate(pagina, 'Downloads › Minhas Músicas › Suno');
    assert.equal(await pausado(), true); // o espaço digitado não deu play
    await clicar(pagina, 'Baixar: Watch');
    await ate(pagina, 'Salva em Downloads › Minhas Músicas › Suno');
    assert.deepEqual(readdirSync(join(downloads, 'Minhas Músicas/Suno')), ['Watch Your Seven.mp3']);

    // A janela do ícone mostra a mesma pasta.
    await opcoes.reload();
    await nomeNaJanela('Downloads › Minhas Músicas › Suno');
    await pagina.bringToFront();
    await clicar(pagina, 'Trocar pasta');
    await ate(pagina, 'Libere a escolha');
    await clicar(pagina, 'Usar uma pasta de Downloads');
    await ate(pagina, 'Pasta dentro de Downloads');
    await digitar('Suno');
    await ate(pagina, 'Downloads › Suno | Trocar pasta');

    // Os atalhos levam às páginas certas do navegador.
    await clicar(pagina, 'Trocar pasta');
    await ate(pagina, 'Libere a escolha');
    await clicar(pagina, 'Usar uma pasta de Downloads');
    await ate(pagina, 'Desligar a pergunta');
    await clicar(pagina, 'Desligar a pergunta');
    const ajuste = await navegador.waitForTarget((x) => /:\/\/settings\/downloads/.test(x.url()), { timeout: 5000 });
    await (await ajuste.page())?.close();
    await pagina.bringToFront();
    await clicar(pagina, 'Cancelar');
    await ate(pagina, 'Trocar pasta');
  });

  await caso('Extensão recarregada com a aba aberta: sobra um painel só, e nenhum erro aparece', async () => {
    await abrirCriacao();
    const gestor = await navegador.newPage();
    await gestor.goto('chrome://extensions');
    const marcas = () => pagina.evaluate(() => [...document.querySelectorAll('#gravador-para-suno')].map((x) => x.dataset.velho || 'novo'));
    for (let vez = 1; vez <= 4; vez++) {
      await pagina.evaluate(() => (document.getElementById('gravador-para-suno').dataset.velho = 'velho'));
      await gestor.evaluate((ext) => chrome.developerPrivate.reload(ext, { failQuietly: true }), id);
      for (let i = 0; i < 40 && (await marcas()).includes('velho'); i++) await espera(100);
      assert.deepEqual(await marcas(), ['novo'], `na ${vez}ª recarga`);
      const erros = await gestor.evaluate((ext) => new Promise((ok) => chrome.developerPrivate.getExtensionInfo(ext, (x) => ok(x.runtimeErrors.map((e) => e.message)))), id);
      assert.deepEqual(erros, []);
    }
    await pagina.bringToFront();
    await clicar(pagina, 'Sim');
    await ate(pagina, 'Esperando o play');
    await pagina.click('#musica-1');
    await ate(pagina, 'Pause a música');
    await espera(500);
    await clicar(pagina, 'Descartar');
    await ate(pagina, 'Esperando o play');
    await pagina.click('#musica-1');
    await ate(pagina, 'Pause a música');
    await espera(900);
    await pagina.click('#alternar');
    const p = await ate(pagina, 'Gravação pronta');
    assert.ok(!p.texto.includes('Não deu'), p.texto);
    assert.deepEqual(await marcas(), ['novo']);

    // Extensão desligada: o painel que ficou explica o que fazer em vez de mostrar um erro do Chrome.
    const ligar = (valor) => gestor.evaluate((ext, v) => chrome.management.setEnabled(ext, v), id, valor);
    await abrirCriacao();
    await ligar(false);
    await espera(400);
    await clicar(pagina, 'Sim');
    await ate(pagina, 'Recarregue a página para continuar');
    await foto(pagina, '26-extensao-atualizada');
    await pagina.evaluate(() => (window.mesmaPagina = true));
    await clicar(pagina, 'Recarregar página');
    await pagina.waitForFunction(() => !window.mesmaPagina && document.readyState === 'complete', { timeout: 5000 });
    await ligar(true);
    await ate(pagina, 'Deseja gravar?');
    await gestor.close();
  });

  assert.deepEqual(erros, []);
} finally {
  await navegador.close();
  servidor.close();
  rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
console.log(falhas ? `\n${falhas} caso(s) com falha` : '\nTudo certo');
process.exit(falhas ? 1 : 0);
