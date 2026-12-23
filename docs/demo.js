// Demonstração: roda o plugin de verdade num chat inventado, com um tradutor de mentira.
(() => {
    // texto -> [tradução para português, idioma de origem]
    const LEITURA = {
        "hey everyone! who's up for a match tonight?": ["e aí pessoal! quem topa uma partida hoje à noite?", "en"],
        "yo estoy listo, solo dame diez minutos": ["eu tô pronto, só me dá dez minutos", "es"],
        "je ne peux pas ce soir, demain ça marche ?": ["hoje não consigo, amanhã pode ser?", "fr"],
        "明日なら大丈夫です！": ["amanhã eu posso!", "ja"],
        "Weekly tournament": ["Torneio semanal", "en"],
        "Sign up before Friday to join the bracket": ["Inscreva-se até sexta para entrar na chave", "en"],
        "Prize": ["Prêmio", "en"],
        "A custom role and bragging rights": ["Um cargo exclusivo e o direito de se gabar", "en"],
        "Join the tournament": ["Entrar no torneio", "en"],
        "See the rules": ["Ver as regras", "en"],
        "I build small games and love co-op nights.": ["Eu crio joguinhos e amo noites de cooperativo.", "en"],
        "sounds good, see you all at nine!": ["combinado, vejo vocês às nove!", "en"],
        "ça marche, à neuf heures !": ["combinado, às nove!", "fr"],
        "vale, nos vemos a las nueve": ["beleza, a gente se vê às nove", "es"]
    };
    // O que "você" escreve -> tradução por idioma
    const ENVIO = {
        "fechado, vejo vocês às nove!": {
            en: "sounds good, see you all at nine!",
            fr: "ça marche, à neuf heures !",
            es: "vale, nos vemos a las nueve"
        }
    };

    const dados = { consentiu: true };
    const chat = document.querySelector("#chat");
    const caixa = document.querySelector("#mensagem");
    const aviso = document.querySelector("#aviso");
    let numero = 100;

    function avisar(texto) {
        aviso.textContent = texto;
        aviso.hidden = false;
        clearTimeout(avisar.fim);
        avisar.fim = setTimeout(() => { aviso.hidden = true; }, 4000);
    }

    const acoes = {
        sendMessage(canal, { content }) {
            const linha = document.createElement("div");
            linha.className = "msg";
            linha.innerHTML = '<span class="avatar" style="background:#5865f2">V</span><div class="corpo"><b>você</b><div></div></div>';
            const alvo = linha.querySelector(".corpo > div");
            alvo.id = "message-content-" + numero++;
            alvo.textContent = content;
            chat.append(linha);
            chat.scrollTop = chat.scrollHeight;
        },
        editMessage() {}
    };

    window.BdApi = {
        Data: {
            load: (_, k) => dados[k],
            save: (_, k, v) => { dados[k] = v; },
            delete: (_, k) => { delete dados[k]; }
        },
        DOM: {
            addStyle: (id, css) => document.head.append(Object.assign(document.createElement("style"), { textContent: css })),
            removeStyle: () => {}
        },
        UI: { showToast: avisar, showConfirmationModal: () => {} },
        Webpack: { getByKeys: () => acoes },
        ReactUtils: { getInternalInstance: () => ({ memoizedProps: { channel: { id: "demo" } } }) },
        Patcher: {
            instead(_, modulo, metodo, gancho) {
                const original = modulo[metodo];
                modulo[metodo] = (...args) => gancho(modulo, args, original);
            },
            unpatchAll: () => {}
        },
        Net: {
            async fetch(url) {
                const parametros = new URL(url).searchParams;
                const texto = parametros.get("q");
                const destino = parametros.get("tl");
                let resposta = LEITURA[texto] || [texto, "pt"];
                if (destino !== "pt-BR") {
                    if (!ENVIO[texto]?.[destino]) avisar("Na demonstração, só a frase de exemplo é traduzida, em inglês, francês ou espanhol.");
                    resposta = [ENVIO[texto]?.[destino] || texto, "pt"];
                }
                await new Promise(r => setTimeout(r, 120));
                return { status: 200, json: async () => [resposta] };
            }
        }
    };
    window.module = { exports: null };

    caixa.addEventListener("keydown", ev => {
        if (ev.key !== "Enter" || !caixa.value.trim()) return;
        BdApi.Webpack.getByKeys().sendMessage("demo", { content: caixa.value.trim() });
        caixa.value = "";
    });
})();
