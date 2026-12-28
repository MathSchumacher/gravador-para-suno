// Roda em um Worker próprio para cada gravação: acumula o áudio e devolve o MP3, ainda sem etiqueta.
import { juntar, preparar } from './som.js';
import { codificar } from './mp3.js';

const blocos = [];
let taxa = 0;

self.onmessage = async ({ data }) => {
  if (data.t === 'bloco') {
    taxa = data.taxa;
    blocos.push(data.canais);
    return;
  }
  try {
    const pronto = blocos.length ? preparar(juntar(blocos, blocos[0].length), taxa) : null;
    if (!pronto) {
      self.postMessage({ t: 'falha', motivo: 'silencio' });
      return;
    }
    const resposta = await fetch(new URL('../lib/mp3.wasm', import.meta.url));
    let ultimo = 0;
    const audio = await codificar(pronto.canais, taxa, {
      wasm: await resposta.arrayBuffer(),
      aoProgredir(valor) {
        if (valor - ultimo < 0.04 && valor < 1) return;
        ultimo = valor;
        self.postMessage({ t: 'progresso', valor });
      },
    });
    self.postMessage({
      t: 'pronto',
      audio: new Blob(audio),
      duracao: pronto.canais[0].length / taxa,
    });
  } catch (erro) {
    self.postMessage({ t: 'falha', motivo: 'erro', detalhe: String(erro?.message || erro) });
  }
};
