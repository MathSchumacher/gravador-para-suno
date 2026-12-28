// Funções puras sobre o áudio: um Float32Array por canal, amostras entre -1 e 1.

const db = (v) => 10 ** (v / 20);

const JANELA_S = 0.02;
const LIMIAR_RELATIVO = db(-55); // abaixo disso, em relação ao pico da música, não se ouve
const LIMIAR_MINIMO = db(-75);
const PICO_DE_GRAVACAO_MUDA = db(-60);
const FOLGA_INICIO_S = 0.02;
const FOLGA_FIM_S = 0.15; // preserva o final natural de reverbs
const TETO = db(-1); // folga para o MP3 não distorcer ao ser decodificado
const GANHO_MAXIMO = db(24);

export function juntar(blocos, canais) {
  const total = blocos.reduce((n, b) => n + b[0].length, 0);
  const saida = Array.from({ length: canais }, () => new Float32Array(total));
  let pos = 0;
  for (let i = 0; i < blocos.length; i++) {
    const bloco = blocos[i];
    for (let c = 0; c < canais; c++) saida[c].set(bloco[c], pos);
    pos += bloco[0].length;
    blocos[i] = null; // libera a memória à medida que copia
  }
  return saida;
}

export function picoDeAmostra(canais) {
  let pico = 0;
  for (const canal of canais) {
    for (let i = 0; i < canal.length; i++) {
      const v = Math.abs(canal[i]);
      if (v > pico) pico = v;
    }
  }
  return pico;
}

// Onde o som começa e termina. Devolve null quando a gravação inteira é silêncio.
export function limitesDoSom(canais, taxa) {
  const total = canais[0]?.length ?? 0;
  const pico = picoDeAmostra(canais);
  if (!total || pico < PICO_DE_GRAVACAO_MUDA) return null;

  const janela = Math.max(1, Math.round(taxa * JANELA_S));
  const limiar = Math.max(pico * LIMIAR_RELATIVO, LIMIAR_MINIMO) ** 2;
  const temSom = (k) => {
    const de = k * janela;
    const ate = Math.min(total, de + janela);
    return canais.some((canal) => {
      let soma = 0;
      for (let i = de; i < ate; i++) soma += canal[i] * canal[i];
      return soma / (ate - de) >= limiar;
    });
  };

  const janelas = Math.ceil(total / janela);
  let primeira = 0;
  while (primeira < janelas && !temSom(primeira)) primeira++;
  if (primeira === janelas) return null;
  let ultima = janelas - 1;
  while (!temSom(ultima)) ultima--;

  return {
    inicio: Math.max(0, primeira * janela - Math.round(taxa * FOLGA_INICIO_S)),
    fim: Math.min(total, (ultima + 1) * janela + Math.round(taxa * FOLGA_FIM_S)),
  };
}

// Pico verdadeiro (entre as amostras), com sobreamostragem de 4x só perto dos trechos altos.
const MEIA = 8;
const FASES = [0.25, 0.5, 0.75].map((f) =>
  Float64Array.from({ length: MEIA * 2 }, (_, k) => {
    const x = k - (MEIA - 1) - f;
    const seno = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    return seno * (0.5 + 0.5 * Math.cos((Math.PI * x) / MEIA));
  }),
);

export function picoReal(canais) {
  const base = picoDeAmostra(canais);
  const perto = base * 0.7;
  let pico = base;
  for (const canal of canais) {
    for (let i = MEIA; i < canal.length - MEIA; i++) {
      if (Math.abs(canal[i]) < perto && Math.abs(canal[i + 1]) < perto) continue;
      for (const fase of FASES) {
        let v = 0;
        for (let k = 0; k < fase.length; k++) v += canal[i - (MEIA - 1) + k] * fase[k];
        v = Math.abs(v);
        if (v > pico) pico = v;
      }
    }
  }
  return pico;
}

// Corta as pontas, leva o pico ao teto e suaviza as bordas. Devolve null se não houver som.
export function preparar(canais, taxa) {
  const limites = limitesDoSom(canais, taxa);
  if (!limites) return null;
  const cortados = canais.map((c) => c.subarray(limites.inicio, limites.fim));
  const ganho = Math.min(TETO / picoReal(cortados), GANHO_MAXIMO);
  const n = cortados[0].length;
  const entrada = Math.min(n, Math.round(taxa * 0.004));
  const saida = Math.min(n, Math.round(taxa * 0.02));
  for (const canal of cortados) {
    for (let i = 0; i < n; i++) canal[i] *= ganho;
    // Sem estas rampas, cortar no meio do som (pausa) deixaria um estalo.
    for (let i = 0; i < entrada; i++) canal[i] *= i / entrada;
    for (let i = 0; i < saida; i++) canal[n - 1 - i] *= i / saida;
  }
  return { canais: cortados, ganho, ...limites };
}
