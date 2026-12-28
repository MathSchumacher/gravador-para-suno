import '../lib/WasmMediaEncoder.min.js';

const TAXAS_MP3 = [32000, 44100, 48000];
const BLOCO = 1152 * 40;

export async function codificar(canais, taxa, { wasm, aoProgredir = () => {} }) {
  const lame = await globalThis.WasmMediaEncoder.createEncoder('audio/mpeg', wasm);
  lame.configure({
    channels: canais.length,
    sampleRate: taxa,
    bitrate: 320,
    ...(TAXAS_MP3.includes(taxa) ? {} : { outputSampleRate: 48000 }),
  });
  const partes = [];
  const total = canais[0].length;
  for (let i = 0; i < total; i += BLOCO) {
    // O buffer devolvido pertence ao codificador, por isso o slice().
    partes.push(lame.encode(canais.map((c) => c.subarray(i, i + BLOCO))).slice());
    aoProgredir(Math.min(1, (i + BLOCO) / total));
  }
  partes.push(lame.finalize().slice());
  return partes;
}
