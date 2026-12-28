# Gravador para Suno

Extensão para Chrome e Brave que grava a música que você tocar no Suno e entrega um MP3 de 320 kbps com o título certo, a capa que você escolher, sem silêncio nas pontas e com o volume ajustado.

## Instalar

1. Baixe o [gravador-para-suno.rar](https://github.com/MathSchumacher/gravador-para-suno/releases/latest/download/gravador-para-suno.rar) e extraia. Dentro dele está a pasta `extensao`, a mesma deste repositório.
2. Abra `chrome://extensions` no Chrome ou `brave://extensions` no Brave.
3. Ligue o **Modo do desenvolvedor**, no canto superior direito.
4. Clique em **Carregar sem compactação** e escolha a pasta `extensao`.
5. Fixe o ícone do **Gravador para Suno** na barra, se quiser.

A pasta `extensao` precisa continuar no lugar, porque o Chrome carrega a extensão direto dela.

Depois de atualizar os arquivos, clique no botão de recarregar da extensão nessa mesma página e recarregue a aba do Suno.

## Usar

1. Abra <https://suno.com/create>. A extensão pergunta **Deseja gravar?**
2. Clique em **Sim** e dê play na música. A gravação começa junto com o som.
3. Pause quando quiser terminar. Se a música chegar ao fim ou você trocar de faixa, ela também para sozinha.
4. Se quiser, clique em **Adicionar capa** e escolha uma imagem do computador (PNG, JPG, WebP, GIF, BMP ou AVIF). Ela é cortada em quadrado pelo centro, convertida para JPG e gravada dentro do MP3.
5. Clique em **Baixar**.

Se a gravação começou no meio da música, clique em **Gravar do início**: a música volta para 0:00 e a gravação recomeça sozinha. **Descartar** joga fora o que foi gravado e volta a esperar o próximo play.

### Mover o painel

Arraste o painel pelo topo, onde fica o título, e solte onde quiser. Minimizado, ele pode ser arrastado por qualquer ponto. O lugar fica guardado para as próximas vezes.

### Deixar gravando e sair

Ligue **Pausar o Suno quando a música terminar**, no painel ou na janela do ícone. No fim da música, a gravação para e o Suno não passa para a próxima. O MP3 fica esperando no painel até você clicar em **Baixar**, então deixe a aba do Suno aberta.

### O ícone da extensão

Clique no ícone, na barra do Chrome, para gravar a próxima música, voltar às gravações prontas, trocar a pasta dos MP3 e mudar as opções.

## Escolher a pasta

Sem nenhuma configuração, os MP3 vão para `Downloads\Suno`. Para mudar, clique em **Trocar pasta** no painel. O mesmo botão na janela do ícone leva até lá.

### No Brave, libere uma vez

O Brave vem com a escolha de pasta bloqueada para todos os sites e extensões. Para poder escolher qualquer pasta do computador:

1. Baixe as músicas prontas, porque o Brave vai reiniciar.
2. Clique em **Trocar pasta** e em **Abrir a opção**. O endereço é `brave://flags/#file-system-access-api`.
3. Em **File System Access API**, troque **Default** por **Enabled**.
4. Clique em **Reiniciar**, no rodapé da página.

Depois disso, **Trocar pasta** abre a janela do Windows. A liberação vale para todo o navegador: outros sites também passam a poder pedir acesso a uma pasta, sempre com a sua confirmação.

Se preferir não mexer no Brave, clique em **Usar uma pasta de Downloads** e digite um nome, como `Músicas` ou `Músicas/Suno`. Se ela não existir, é criada. Se o navegador perguntar onde salvar cada música, clique em **Desligar a pergunta** e desligue **Perguntar onde salvar cada arquivo antes de fazer download**.

### Escolher qualquer pasta

1. Clique em **Trocar pasta** e escolha a pasta na janela do Windows.
2. Confirme a permissão que o navegador pede.
3. Na próxima vez que você voltar ao Suno e clicar em **Baixar**, o navegador pergunta de novo. Escolha **Permitir em todos os acessos**, e ele não pergunta mais.

Se você recusar, o MP3 vai para Downloads e o painel avisa.

A permissão é dada ao `suno.com`, porque é na página dele que a escolha acontece. Enquanto ela valer, o site também tem acesso técnico a essa pasta. Por isso, prefira uma pasta só para as músicas.

## Como funciona

| Parte | O que faz |
| --- | --- |
| `conteudo/captura.js` | Lê o som direto do player do Suno, antes do controle de volume. Volume baixo, mudo e sons de outras abas não afetam a gravação. |
| `conteudo/principal.js` | Decide quando perguntar, gravar e parar, a partir dos eventos do player. |
| `conteudo/painel.js` | O painel na página, com o visual do Suno. |
| `motor/som.js` | Corta o silêncio das pontas e leva o pico a -1 dB, o volume mais alto sem distorcer. |
| `motor/mp3.js` | Codifica em MP3 com o LAME. |
| `motor/etiqueta.js` e `motor/capa.js` | Gravam título, artista e capa dentro do arquivo. |
| `motor/pasta.js` | Guarda a pasta escolhida e salva nela ou dentro de Downloads. |
| `janela/` | A janela que abre no ícone da extensão. |
| `segundo-plano.js` | Coloca o painel nas abas do Suno que já estavam abertas e impede o Chrome de suspender a aba com MP3 esperando. |

Tudo acontece no seu computador. A extensão não envia nada para a internet e só funciona em `suno.com`.

## Se o Suno mudar o site

A extensão depende de três pontos da página:

- o player, em `<audio id="active-audio-play">`. Sem esse `id`, ela usa o primeiro `<audio>` da página;
- o botão de pausa da barra, `aria-label="Playbar: Pause button"`, usado para pausar no fim da música. Sem ele, ela pausa o player direto;
- o título, no link da barra com `aria-label="Playbar: Title for …"`. Sem ele, ela usa o título que o site informa ao Windows.

O botão de pausa fica em `conteudo/principal.js`, e os outros dois em `conteudo/captura.js`.

## Testes

```powershell
npm install
```

```powershell
npm test
```

```powershell
npm run test:navegador
```

O teste no navegador abre o Chrome instalado em um perfil temporário e precisa de `ffmpeg` e `openssl`. Se o `ffmpeg` não estiver no PATH, informe o caminho dele na variável `FFMPEG`. Para testar no Brave, informe o caminho do `brave.exe` na variável `CHROME`. Com `LIBERAR_PASTAS=1`, o teste liga nele a opção que libera a escolha de pasta.

## Aviso

Projeto independente, sem vínculo com a Suno. O nome e o logotipo da Suno pertencem à empresa. Grave só músicas que você tem o direito de usar e siga os termos do serviço.
