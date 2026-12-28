// Etiqueta ID3v2.3 com título, artista e capa, que o Windows e os players leem.
function quadro(id, corpo) {
  const saida = new Uint8Array(10 + corpo.length);
  for (let i = 0; i < 4; i++) saida[i] = id.charCodeAt(i);
  new DataView(saida.buffer).setUint32(4, corpo.length);
  saida.set(corpo, 10);
  return saida;
}

function texto(id, valor) {
  const corpo = new Uint8Array(3 + valor.length * 2);
  corpo.set([1, 0xff, 0xfe]); // UTF-16 com marca de ordem
  for (let i = 0; i < valor.length; i++) {
    const u = valor.charCodeAt(i);
    corpo[3 + i * 2] = u & 255;
    corpo[4 + i * 2] = u >> 8;
  }
  return quadro(id, corpo);
}

function imagem(jpeg) {
  const inicio = [0, ...[...'image/jpeg'].map((c) => c.charCodeAt(0)), 0, 3, 0]; // 3 = capa da frente
  const corpo = new Uint8Array(inicio.length + jpeg.length);
  corpo.set(inicio);
  corpo.set(jpeg, inicio.length);
  return quadro('APIC', corpo);
}

export function etiqueta({ titulo, artista, capa }) {
  const quadros = [];
  if (titulo) quadros.push(texto('TIT2', titulo));
  if (artista) quadros.push(texto('TPE1', artista));
  if (capa) quadros.push(imagem(capa));
  const n = quadros.reduce((soma, q) => soma + q.length, 0);
  return [
    new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, (n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127]),
    ...quadros,
  ];
}
