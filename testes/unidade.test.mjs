import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { etiqueta } from '../extensao/motor/etiqueta.js';
import { codificar } from '../extensao/motor/mp3.js';
import { nomeDeArquivo, nomeDeSubpasta } from '../extensao/motor/nome.js';
import { juntar, limitesDoSom, picoDeAmostra, picoReal, preparar } from '../extensao/motor/som.js';

const TAXA = 48000;

// partes: [segundos, amplitude], em estéreo
function sinal(...partes) {
  const total = partes.reduce((n, [s]) => n + Math.round(s * TAXA), 0);
  const canal = new Float32Array(total);
  let pos = 0;
  for (const [s, amplitude] of partes) {
    const n = Math.round(s * TAXA);
    for (let i = 0; i < n; i++) canal[pos + i] = amplitude * Math.sin((2 * Math.PI * 440 * i) / TAXA);
    pos += n;
  }
  return [canal, canal.slice()];
}
const segundos = (l) => [l.inicio / TAXA, l.fim / TAXA];
const perto = (a, b, folga) => assert.ok(Math.abs(a - b) <= folga, `${a} deveria ser ~${b}`);

test('corta o silêncio do início e do fim', () => {
  const [inicio, fim] = segundos(limitesDoSom(sinal([1.5, 0], [3, 0.5], [2, 0]), TAXA));
  perto(inicio, 1.5, 0.045);
  perto(fim, 4.5, 0.18);
});

test('mantém o silêncio que fica no meio da música', () => {
  const [inicio, fim] = segundos(limitesDoSom(sinal([1, 0.5], [4, 0], [1, 0.5]), TAXA));
  assert.equal(inicio, 0);
  assert.equal(fim, 6);
});

test('não corta uma introdução baixa e trata chiado fraco como silêncio', () => {
  const [inicio] = segundos(limitesDoSom(sinal([1, 0.0004], [2, 0.01], [2, 0.8]), TAXA));
  perto(inicio, 1, 0.045);
});

test('gravação muda não vira MP3', () => {
  assert.equal(limitesDoSom(sinal([2, 0]), TAXA), null);
  assert.equal(preparar(sinal([2, 0.0001]), TAXA), null);
  assert.equal(preparar([new Float32Array(0)], TAXA), null);
});

test('leva o volume a -1 dB tanto para música baixa quanto para alta', () => {
  for (const amplitude of [0.08, 0.5, 1]) {
    const { canais } = preparar(sinal([1, amplitude]), TAXA);
    perto(20 * Math.log10(picoReal(canais)), -1, 0.1);
  }
});

test('mede o pico entre as amostras', () => {
  // Senoide a 1/4 da taxa com fase de 45 graus: as amostras param em 0,707, a onda chega a 1.
  const canal = Float32Array.from({ length: 4800 }, (_, i) => Math.sin((Math.PI / 2) * i + Math.PI / 4));
  perto(picoDeAmostra([canal]), 0.707, 0.001);
  // As pontas do sinal são abruptas e passam um pouco de 1, por isso a folga maior.
  perto(picoReal([canal]), 1, 0.06);
});

test('preserva a diferença de volume entre os canais', () => {
  const [esquerda] = sinal([1, 0.4]);
  const direita = esquerda.map((v) => v / 2);
  const { canais } = preparar([esquerda, direita], TAXA);
  perto(picoDeAmostra([canais[0]]) / picoDeAmostra([canais[1]]), 2, 0.001);
});

test('junta os blocos na ordem', () => {
  const b = (...v) => [Float32Array.from(v), Float32Array.from(v.map((x) => -x))];
  assert.deepEqual(juntar([b(1, 2), b(3), b(4, 5)], 2).map((c) => [...c]), [[1, 2, 3, 4, 5], [-1, -2, -3, -4, -5]]);
});

test('nomes de arquivo', () => {
  const agora = new Date(2026, 11, 27, 14, 5);
  const casos = {
    'Watch Your Seven': 'Watch Your Seven',
    'Saga Cômica Cearense': 'Saga Cômica Cearense',
    'AC/DC: "ao vivo"?': 'AC DC ao vivo',
    '..\\..\\Windows': 'Windows',
    'fim...': 'fim',
    CON: 'CON_',
    '🔥': '🔥',
    '\\': 'Suno 2026-12-27 14h05',
    '': 'Suno 2026-12-27 14h05',
  };
  for (const [titulo, esperado] of Object.entries(casos)) assert.equal(nomeDeArquivo(titulo, agora), esperado);
  assert.equal([...nomeDeArquivo('a'.repeat(400), agora)].length, 120);
});

test('pasta dentro de Downloads', () => {
  const casos = {
    Suno: 'Suno',
    ' Minhas Músicas ': 'Minhas Músicas',
    'Músicas/Suno': 'Músicas/Suno',
    'Músicas\\Suno\\': 'Músicas/Suno',
    '../../Windows': 'Windows',
    'a:b': null,
    'C:\\Músicas': null,
    '\\\\servidor\\pasta': null,
    '/etc': null,
    '..': null,
    '': null,
  };
  for (const [texto, esperado] of Object.entries(casos)) assert.equal(nomeDeSubpasta(texto), esperado, texto);
});

test('gera MP3 de 320 kbps com a etiqueta no começo', async () => {
  const wasm = await readFile(new URL('../extensao/lib/mp3.wasm', import.meta.url));
  const { canais } = preparar(sinal([0.5, 0], [2, 0.5]), TAXA);
  const partes = [...etiqueta({ titulo: 'Título', artista: 'eu' }), ...(await codificar(canais, TAXA, { wasm }))];
  const mp3 = Buffer.concat(partes);
  assert.equal(mp3.toString('latin1', 0, 3), 'ID3');
  perto(mp3.length, (320000 / 8) * (canais[0].length / TAXA), 4000);
});
