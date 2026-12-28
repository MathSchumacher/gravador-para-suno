// Abas do Suno que já estavam abertas não recebem a extensão quando ela é instalada, recarregada
// ou reativada. O onInstalled nem sempre dispara nesses casos, então a conferência roda sempre que
// este script liga: onde não houver um painel vivo respondendo, ele é colocado.
async function conferirAbas() {
  const { js } = chrome.runtime.getManifest().content_scripts[0];
  for (const aba of await chrome.tabs.query({ url: 'https://suno.com/*', status: 'complete' })) {
    chrome.tabs
      .sendMessage(aba.id, { tipo: 'situacao' })
      .catch(() => chrome.scripting.executeScript({ target: { tabId: aba.id }, files: js }))
      .catch(() => {}); // aba suspensa ou em página de erro: o próximo carregamento resolve
  }
}
chrome.runtime.onInstalled.addListener(conferirAbas);
conferirAbas();

// Páginas de ajuste do navegador, que uma página comum não pode abrir.
const AJUSTES = {
  'escolha-de-pasta': 'chrome://flags/#file-system-access-api',
  'perguntar-onde-salvar': 'chrome://settings/downloads',
};

chrome.runtime.onMessage.addListener((mensagem, { tab }) => {
  if (mensagem?.tipo === 'abrir-ajuste') chrome.tabs.create({ url: AJUSTES[mensagem.qual] });
  if (mensagem?.tipo === 'segurar-aba' && tab) {
    chrome.tabs.update(tab.id, { autoDiscardable: !mensagem.segurar });
  }
});
