<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/banner-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/banner-light.svg">
  <img alt="TraduzAí — tradutor para Discord" src="./assets/banner-dark.svg" width="100%">
</picture>

**O que está em outro idioma aparece em português, em tempo real.**
E você escreve em português e envia no idioma que quiser.

[**⬇️ Baixar**](https://github.com/YuriCostaa/traduzai-discord/releases/latest/download/TraduzAi.plugin.js) ·
[**▶️ Testar no navegador**](https://yuricostaa.github.io/traduzai-discord/) ·
[**🎬 Vídeo**](https://yuricostaa.github.io/traduzai-discord/#video) ·
[**English**](README.en.md)

![Demonstração do TraduzAí traduzindo um chat](docs/midia/traduzai.gif)

<sub>Imagens feitas numa demonstração, com pessoas e mensagens inventadas.</sub>

</div>

> [!WARNING]
> Os [Termos do Discord](https://discord.com/terms) proíbem modificar o aplicativo. Usar BetterDiscord ou userscripts **pode levar à suspensão da sua conta**. Instale sabendo disso.

## ✨ O que ele faz

| | |
|---|---|
| 💬 **Traduz o que você lê** | Mensagens, caixas de bots, botões, nomes de canais, tópicos e prévia de resposta. De qualquer idioma que o Google reconheça (botões e nomes muito curtos, só do inglês). |
| 👀 **Mostrar original** | Um clique, como no X. |
| ✍️ **Envia em outro idioma** | Inglês, espanhol, francês, alemão, italiano, japonês, coreano, russo ou chinês. Vale só para aquele chat. |
| ⌨️ **Alt+T** | Selecione qualquer texto (bio, regras, janelas de bots) e traduza na hora. |
| 🔒 **DMs desligadas por padrão** | Você liga nas configurações se quiser. |

Links, menções, emojis e blocos de código continuam como estavam. Se a tradução do envio falhar, **a mensagem não é enviada** e o texto é copiado para você.

| Original | Enviando em outro idioma |
|---|---|
| ![Chat em vários idiomas, com o original visível](docs/midia/original.png) | ![Mensagem escrita em português e enviada em inglês](docs/midia/enviar.png) |

## 📦 Instalar

### No aplicativo do Discord (recomendado)

1. Instale o [BetterDiscord](https://betterdiscord.app).
2. Baixe o [**TraduzAi.plugin.js**](https://github.com/YuriCostaa/traduzai-discord/releases/latest/download/TraduzAi.plugin.js).
3. No Discord: **Configurações → Plugins → Abrir pasta de plugins** e coloque o arquivo lá.
4. Ligue o **TraduzAi** e clique em **Ativar** no aviso.
5. Para ler DMs traduzidas: engrenagem do plugin → **Traduzir também mensagens privadas**.
6. Para enviar em outro idioma: use o seletor ao lado da caixa de mensagem.

### No navegador (Tampermonkey)

1. Instale o [Tampermonkey](https://www.tampermonkey.net). No Chrome, permita scripts de usuário nos detalhes da extensão.
2. Abra [**traduzai.user.js**](https://github.com/YuriCostaa/traduzai-discord/releases/latest/download/traduzai.user.js) e confirme.

A versão de navegador **só traduz a leitura** (e o Alt+T). Ela não envia em outro idioma, e até agora só foi testada em simulação, não no site do Discord.

## ❓ Perguntas

**É grátis?** Sim, e o código é aberto.

**Preciso de chave ou conta de tradutor?** Não.

**Para onde vai o texto?** Para o Google Tradutor: o que aparece na tela e, com um idioma de envio escolhido, o que você escreve. O plugin não tem servidor próprio e não grava suas mensagens em arquivo.

**Pode parar de funcionar?** Pode. O endereço de tradução é gratuito, mas não oficial: ele pode limitar os pedidos (o plugin pausa por 5 minutos) ou deixar de existir. Atualizações do Discord também podem quebrar algo.

**O que não é traduzido?** Texto dentro de imagens, comandos e os menus do próprio Discord (esses você muda em Configurações → Idioma). Negrito e itálico aparecem só no original.

**Como desinstalar?** Apague o arquivo da pasta de plugins.

## 🐞 Achou um problema?

[Abra uma issue](https://github.com/YuriCostaa/traduzai-discord/issues) dizendo onde o texto apareceu. **Não cole conversas privadas.**

Se o projeto te ajudou, deixe uma ⭐ — ajuda outras pessoas a encontrarem.

## 🛠️ Desenvolvimento

```bash
node build.js                    # gera dist/ e a demonstração
node --test test/core.test.js    # testes
node test/servidor.js            # simulação em http://localhost:8766
```

## Licença

[MIT](LICENSE). Projeto independente, sem ligação com o Discord ou o Google.
