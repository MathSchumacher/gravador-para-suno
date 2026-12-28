// Página oculta da extensão dentro da aba do Suno. Processa e salva fora do alcance do site.
import { etiqueta } from './etiqueta.js';
import { nomeDeArquivo } from './nome.js';
import { salvarEmDownloads } from './pasta.js';

const senhas = new Set();
const trabalhos = new Map(); // id -> { worker, titulo, artista } e, quando pronto, { audio, capa }

const montar = (trabalho) => new Blob([...etiqueta(trabalho), trabalho.audio], { type: 'audio/mpeg' });

// Só o script da extensão consegue enviar a senha por chrome.runtime. A página do Suno, não.
chrome.runtime.onMessage.addListener((mensagem, _origem, responder) => {
  if (mensagem?.tipo === 'senha-do-motor') {
    senhas.add(mensagem.senha);
    responder(true);
  }
});

window.addEventListener('message', ({ data, ports }) => {
  if (!ports[0] || !senhas.delete(data?.senha)) return;
  const porta = ports[0];
  porta.onmessage = (evento) => atender(evento.data, (m) => porta.postMessage(m));
  porta.postMessage({ t: 'ligado' });
});

function novoWorker(id, responder) {
  const worker = new Worker('processador.js', { type: 'module' });
  const encerrar = (mensagem) => {
    worker.terminate();
    responder({ id, ...mensagem });
  };
  worker.onmessage = ({ data }) => {
    if (data.t === 'progresso') {
      responder({ id, ...data });
    } else if (data.t === 'pronto') {
      const trabalho = trabalhos.get(id);
      Object.assign(trabalho, { worker: null, audio: data.audio });
      encerrar({ t: 'pronto', duracao: data.duracao, bytes: montar(trabalho).size });
    } else {
      trabalhos.delete(id);
      encerrar(data);
    }
  };
  worker.onerror = (erro) => {
    trabalhos.delete(id);
    encerrar({ t: 'falha', motivo: 'erro', detalhe: erro.message || 'Falha ao processar' });
  };
  return worker;
}

function prepararCapa(arquivo) {
  return new Promise((ok, erro) => {
    const worker = new Worker('capa.js', { type: 'module' });
    const encerrar = (fim, valor) => {
      worker.terminate();
      fim(valor);
    };
    worker.onmessage = ({ data }) => (data ? encerrar(ok, data) : encerrar(erro, new Error('Imagem recusada')));
    worker.onerror = (e) => encerrar(erro, new Error(e.message));
    worker.postMessage(arquivo);
  });
}

async function atender(pedido, responder) {
  const { t, id } = pedido;
  const trabalho = trabalhos.get(id);
  if (t === 'iniciar') {
    trabalhos.set(id, { worker: novoWorker(id, responder) });
  } else if (t === 'bloco') {
    trabalho?.worker?.postMessage(pedido, pedido.canais.map((c) => c.buffer));
  } else if (t === 'terminar') {
    if (!trabalho) return;
    trabalho.titulo = pedido.titulo;
    trabalho.artista = pedido.artista;
    trabalho.worker.postMessage({ t: 'terminar' });
  } else if (t === 'descartar') {
    trabalho?.worker?.terminate();
    trabalhos.delete(id);
  } else if (t === 'capa') {
    try {
      const { jpeg, miniatura } = await prepararCapa(pedido.arquivo);
      trabalho.capa = jpeg;
      responder({ t: 'capa', id, miniatura, bytes: montar(trabalho).size });
    } catch {
      responder({ t: 'capa-recusada', id });
    }
  } else if (t === 'salvar') {
    try {
      // `aviso` diz por que a pasta escolhida ficou de fora, quando ela existe.
      const { aviso = null, pasta } = pedido;
      responder({ t: 'salvo', id, ...(await salvarEmDownloads(nomeDeArquivo(trabalho.titulo), montar(trabalho))), aviso, pasta });
    } catch (erro) {
      const detalhe = String(erro?.message || erro);
      responder({ t: 'nao-salvo', id, detalhe, cancelado: detalhe === 'USER_CANCELED' });
    }
  } else if (t === 'arquivo') {
    responder({ t: 'arquivo', id, nome: nomeDeArquivo(trabalho.titulo), mp3: montar(trabalho) });
  }
}
