// Prepara a imagem escolhida: quadrada, em JPEG e leve, que é o que todo player aceita como capa.
// Roda em um Worker porque, na página oculta do motor, o navegador deixa a conversão para quando
// estiver ocioso, e cada capa esperava 1 segundo.
const LADO_MAXIMO = 1000;
const LADO_MINIATURA = 112;

function desenhar(foto, lado) {
  const tela = new OffscreenCanvas(lado, lado);
  const lapis = tela.getContext('2d');
  lapis.imageSmoothingQuality = 'high';
  const recorte = Math.min(foto.width, foto.height);
  lapis.drawImage(foto, (foto.width - recorte) / 2, (foto.height - recorte) / 2, recorte, recorte, 0, 0, lado, lado);
  return tela;
}

async function preparar(arquivo) {
  const foto = await createImageBitmap(arquivo);
  try {
    const lado = Math.min(LADO_MAXIMO, foto.width, foto.height);
    const blob = await desenhar(foto, lado).convertToBlob({ type: 'image/jpeg', quality: 0.92 });
    const mini = desenhar(foto, LADO_MINIATURA);
    return {
      jpeg: new Uint8Array(await blob.arrayBuffer()),
      // Vai como pixels, porque a política do site pode proibir imagens vindas de fora.
      miniatura: mini.getContext('2d').getImageData(0, 0, LADO_MINIATURA, LADO_MINIATURA),
    };
  } finally {
    foto.close();
  }
}

// Responde null quando o arquivo não é uma imagem que o navegador abra.
addEventListener('message', async ({ data }) => postMessage(await preparar(data).catch(() => null)));
