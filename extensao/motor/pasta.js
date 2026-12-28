// Onde os MP3 são salvos. A pasta escolhida fica guardada no IndexedDB da página do Suno, e quem a usa
// é o script do painel: o navegador não deixa passar o acesso adiante, e recolhe o que foi dado a uma
// janela da extensão assim que ela fecha. O nome dela em chrome.storage (pastaDaPagina) indica que é
// ela que vale. Sem pasta escolhida, quem salva é o motor, dentro de Downloads.
import { nomeDeSubpasta } from './nome.js';

const CHAVE = 'pasta';

// Pasta dentro de Downloads.
const lerSubpasta = async () => (await chrome.storage.local.get('subpasta')).subpasta || 'Suno';
const porExtenso = (subpasta) => subpasta.replaceAll('/', ' › ');

export async function guardarSubpasta(texto) {
  const subpasta = nomeDeSubpasta(texto);
  if (!subpasta) throw new Error('Escreva só o nome de uma pasta dentro de Downloads, como Músicas ou Músicas/Suno.');
  await chrome.storage.local.set({ subpasta });
  await chrome.storage.local.remove('pastaDaPagina');
}

function banco() {
  return new Promise((ok, erro) => {
    const pedido = indexedDB.open('gravador', 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore('config');
    pedido.onsuccess = () => ok(pedido.result);
    pedido.onerror = () => erro(pedido.error);
  });
}

async function noBanco(modo, acao) {
  const bd = await banco();
  try {
    return await new Promise((ok, erro) => {
      const transacao = bd.transaction('config', modo);
      const pedido = acao(transacao.objectStore('config'));
      transacao.oncomplete = () => ok(pedido.result);
      transacao.onerror = transacao.onabort = () => erro(transacao.error);
    });
  } finally {
    bd.close();
  }
}

const lerPasta = () => noBanco('readonly', (s) => s.get(CHAVE));
export async function guardarPasta(pasta) {
  await noBanco('readwrite', (s) => s.put(pasta, CHAVE));
  await chrome.storage.local.set({ pastaDaPagina: pasta.name });
}

// A pasta que vale. Só o nome: a permissão é conferida na hora de salvar, por liberarPasta.
export async function destino() {
  const { pastaDaPagina } = await chrome.storage.local.get('pastaDaPagina');
  return pastaDaPagina ? { nome: pastaDaPagina, escolhida: true } : { nome: porExtenso(await lerSubpasta()), escolhida: false };
}

async function nomeLivre(pasta, nome) {
  for (let n = 0; ; n++) {
    const tentativa = n ? `${nome} (${n}).mp3` : `${nome}.mp3`;
    try {
      await pasta.getFileHandle(tentativa);
    } catch (erro) {
      if (erro.name === 'NotFoundError') return tentativa;
      if (erro.name !== 'TypeMismatchError') throw erro;
    }
  }
}

// Só pede a permissão se ela faltar. Devolve o motivo quando a pasta não puder ser usada.
export async function liberarPasta() {
  const pasta = await lerPasta().catch(() => null);
  if (!pasta) return 'indisponivel'; // os dados do site foram limpos
  const resposta = await pasta.requestPermission({ mode: 'readwrite' }).catch(() => 'denied');
  return resposta === 'granted' ? null : 'bloqueada';
}

export async function salvarNaPasta(nome, blob) {
  const pasta = await lerPasta();
  // Sem isto, uma pasta apagada pareceria só um nome livre.
  await pasta.keys().next();
  const arquivo = await nomeLivre(pasta, nome);
  const alvo = await pasta.getFileHandle(arquivo, { create: true });
  try {
    const escrita = await alvo.createWritable();
    await escrita.write(blob);
    await escrita.close();
  } catch (erro) {
    await pasta.removeEntry(arquivo).catch(() => {});
    throw erro;
  }
  return arquivo;
}

export async function salvarEmDownloads(nome, blob) {
  const subpasta = await lerSubpasta();
  const url = URL.createObjectURL(blob);
  try {
    const id = await chrome.downloads.download({
      url,
      filename: `${subpasta}/${nome}.mp3`,
      conflictAction: 'uniquify',
      saveAs: false,
    });
    // Só conta como salvo quando o Chrome confirma que o arquivo está completo.
    const caminho = await new Promise((ok, erro) => {
      const conferir = async () => {
        const [item] = await chrome.downloads.search({ id });
        if (item?.state === 'complete') terminar(ok, item.filename.split(/[\\/]/));
        else if (!item || item.state === 'interrupted') {
          terminar(erro, new Error(item?.error || 'O download foi cancelado'));
        }
      };
      const ouvir = (mudanca) => mudanca.id === id && mudanca.state && conferir();
      const terminar = (fim, valor) => {
        chrome.downloads.onChanged.removeListener(ouvir);
        fim(valor);
      };
      chrome.downloads.onChanged.addListener(ouvir);
      conferir();
    });
    // Se o navegador perguntou onde salvar, a pessoa pode ter escolhido outro lugar.
    const pasta = caminho.slice(0, -1).join('/');
    const onde = pasta.endsWith(`/${subpasta}`) ? `Downloads › ${porExtenso(subpasta)}` : caminho.at(-2);
    return { onde, arquivo: caminho.at(-1) };
  } finally {
    URL.revokeObjectURL(url);
  }
}
