// Interface da extensão. Abre no ícone e, quando preciso, em uma aba (é também a página de opções).
import { destino } from '../motor/pasta.js';

const $ = (id) => document.getElementById(id);
const emAba = !!(await chrome.tabs.getCurrent());
document.body.classList.toggle('aba', emAba);

// ---------------------------------------------------------------- gravação

const CRIAR = 'https://suno.com/create?wid=default';

async function falarCom(aba, tipo) {
  try {
    return await chrome.tabs.sendMessage(aba.id, { tipo });
  } catch {
    // A aba já estava aberta antes da extensão chegar.
    const { js } = chrome.runtime.getManifest().content_scripts[0];
    await chrome.scripting.executeScript({ target: { tabId: aba.id }, files: js });
    return chrome.tabs.sendMessage(aba.id, { tipo });
  }
}

// O primeiro botão é o principal.
function mostrarGravacao(estado, detalhe, ...botoes) {
  $('estado').textContent = estado;
  $('detalhe').textContent = detalhe;
  $('acoes').replaceChildren(...botoes.map(([rotulo, acao], i) => {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.textContent = rotulo;
    botao.className = i ? '' : 'forte';
    botao.addEventListener('click', async () => {
      await acao();
      window.close();
    });
    return botao;
  }));
  $('gravacao').hidden = false;
}

// A aba da frente tem preferência. Se ela não for do Suno, vale a que estiver aberta atrás.
const [ativa] = await chrome.tabs.query({ active: true, currentWindow: true });
const abas = await chrome.tabs.query({ url: 'https://suno.com/*' });
const aba = abas.find((a) => a.id === ativa?.id) || abas[0];

const naAba = (acao) => async () => {
  await acao();
  if (aba.id === ativa?.id) return;
  await chrome.windows.update(aba.windowId, { focused: true });
  await chrome.tabs.update(aba.id, { active: true });
};

function desenharGravacao(situacao) {
  if (!aba) {
    mostrarGravacao('Abra o Suno para gravar', 'A gravação acontece na aba do Suno.', ['Abrir o Suno', () => chrome.tabs.create({ url: CRIAR })]);
    return;
  }
  if (!situacao) {
    mostrarGravacao('O Suno não respondeu', 'Recarregue a aba e tente de novo.', ['Recarregar o Suno', naAba(() => chrome.tabs.reload(aba.id))]);
    return;
  }
  const { vista, titulo, prontas } = situacao;
  const musica = titulo || 'Música sem título';
  const ver = (rotulo) => [rotulo, naAba(() => falarCom(aba, 'mostrar'))];
  const gravar = ['Gravar a próxima música', naAba(() => falarCom(aba, 'gravar'))];
  if (vista === 'gravando') mostrarGravacao('Gravando', musica, ver('Ver na página'));
  else if (vista === 'armado') mostrarGravacao('Esperando o play', 'Dê play na música que você quer gravar.', ver('Ver na página'));
  else if (vista === 'processando') mostrarGravacao('Preparando o MP3', musica, ver('Ver na página'));
  else if (prontas) mostrarGravacao(prontas === 1 ? '1 gravação na página' : `${prontas} gravações na página`, 'Baixe antes de fechar a aba do Suno.', ver('Ver gravações'), ['Gravar outra', gravar[1]]);
  else mostrarGravacao('Pronto para gravar', 'A gravação começa no próximo play.', gravar);
}

// ---------------------------------------------------------------- pasta

// Quem escolhe e usa a pasta é o painel, na aba do Suno. Aqui aparece qual é, e o clique leva até lá.
async function desenharPasta() {
  const { nome, escolhida } = await destino();
  $('nome').textContent = escolhida ? nome : `Downloads › ${nome}`;
  $('situacao').textContent = aba ? 'Os MP3 vão direto para ela' : 'Abra o Suno para trocar a pasta';
  $('escolher').hidden = !aba;
  $('padrao').hidden = !escolhida;
}

$('escolher').addEventListener('click', async () => {
  await naAba(() => falarCom(aba, 'escolher-pasta'))();
  if (!emAba) window.close();
});
$('padrao').addEventListener('click', () => chrome.storage.local.remove('pastaDaPagina'));

// ---------------------------------------------------------------- opções

const { pausarNoFim } = await chrome.storage.local.get('pausarNoFim');
$('pausar').checked = !!pausarNoFim;
$('pausar').addEventListener('change', () => chrome.storage.local.set({ pausarNoFim: $('pausar').checked }));

await desenharPasta();
chrome.storage.local.onChanged.addListener(({ pastaDaPagina, subpasta }) => (pastaDaPagina || subpasta) && desenharPasta());
if (!emAba) desenharGravacao(aba && (await falarCom(aba, 'situacao').catch(() => null)));
