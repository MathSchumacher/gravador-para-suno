const RESERVADOS = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;

// Transforma o título em um nome aceito pelo Windows, macOS e Linux.
export function nomeDeArquivo(titulo, agora = new Date()) {
  let nome = String(titulo || '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/[\p{Cc}\p{Cs}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.~]+|[\s.~]+$/g, '');
  nome = [...nome].slice(0, 120).join('').trimEnd();
  if (!/[\p{L}\p{N}\p{S}]/u.test(nome)) {
    const p = (n) => String(n).padStart(2, '0');
    return `Suno ${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())} ${p(agora.getHours())}h${p(agora.getMinutes())}`;
  }
  return RESERVADOS.test(nome) ? `${nome}_` : nome;
}

// Pasta dentro de Downloads, com "/" entre os níveis. Um caminho completo não serve: devolve null.
export function nomeDeSubpasta(texto) {
  if (/^\s*([a-z]:|[\\/])/i.test(texto)) return null;
  const niveis = texto.split(/[\\/]/).filter((nivel) => /[\p{L}\p{N}]/u.test(nivel));
  return niveis.map((nivel) => nomeDeArquivo(nivel)).join('/') || null;
}
