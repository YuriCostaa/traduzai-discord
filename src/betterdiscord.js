module.exports = class TraduzAi {
    start() {
        this.ligado = true;
        if (BdApi.Data.load("TraduzAi", "consentiu")) return this.ligar();
        BdApi.UI.showConfirmationModal("TraduzAí", AVISO, {
            confirmText: "Ativar",
            cancelText: "Agora não",
            onConfirm: () => {
                BdApi.Data.save("TraduzAi", "consentiu", true);
                if (this.ligado) this.ligar();
            }
        });
    }

    ligar() {
        BdApi.DOM.addStyle("TraduzAi", CSS);
        const buscar = async url => {
            const r = await BdApi.Net.fetch(url, { timeout: 8000 });
            return { status: r.status, json: r.status === 200 ? await r.json() : null };
        };
        this.ligarEnvio(buscar);
        this.desligarSelecao = ligarSelecao(buscar);
        this.tradutor = criarTradutor({
            buscar,
            emDM: () => location.pathname.startsWith("/channels/@me"),
            opcoes: () => ({ traduzirDM: !!BdApi.Data.load("TraduzAi", "traduzirDM") })
        });
        if (BdApi.Data.load("TraduzAi", "automatica") !== false) this.tradutor.iniciar();
        this.ligarChave();
    }

    /** Chave no topo da janela que liga e desliga a tradução automática. */
    ligarChave() {
        const chave = this.chave = document.createElement("button");
        chave.type = "button";
        chave.className = "traduzai-chave";
        chave.setAttribute("role", "switch");
        const nome = document.createElement("span");
        nome.textContent = "Traduzir";
        chave.append(nome, document.createElement("i"));
        const pintar = ligada => {
            chave.setAttribute("aria-checked", String(ligada));
            chave.title = ligada ? "Tradução automática ligada" : "Tradução automática desligada";
        };
        pintar(BdApi.Data.load("TraduzAi", "automatica") !== false);
        chave.addEventListener("click", () => {
            const ligada = chave.getAttribute("aria-checked") !== "true";
            BdApi.Data.save("TraduzAi", "automatica", ligada);
            pintar(ligada);
            if (ligada) this.tradutor.iniciar();
            else this.tradutor.parar();
        });
        // Ao lado da Caixa de Entrada; sem ela, solta no canto superior direito.
        const montar = () => {
            const entrada = document.querySelector('[aria-label="Caixa de Entrada"], [aria-label="Inbox"]');
            if (entrada) {
                if (entrada.previousElementSibling === chave) return;
                chave.classList.remove("solta");
                entrada.before(chave);
            } else if (!chave.isConnected) {
                chave.classList.add("solta");
                document.body.append(chave);
            }
        };
        this.observadorChave = new MutationObserver(montar);
        this.observadorChave.observe(document.body, { childList: true, subtree: true });
        montar();
    }

    /** Traduz o que você envia, só quando um idioma está escolhido no seletor. */
    ligarEnvio(buscar) {
        const acoes = BdApi.Webpack.getByKeys("sendMessage", "editMessage");
        if (!acoes) return BdApi.UI.showToast("TraduzAí: tradução de envio indisponível nesta versão do Discord", { type: "warning" });
        const escolhas = () => BdApi.Data.load("TraduzAi", "idiomasPorChat") || {};
        // A escolha global de versões antigas não vale mais.
        BdApi.Data.delete("TraduzAi", "idiomaEnvio");
        const envio = criarEnvio({
            idiomaDo: canal => escolhas()[canal] || "",
            buscar,
            aoFalhar: (texto, erro) => {
                navigator.clipboard.writeText(texto).catch(() => {});
                BdApi.UI.showToast("TraduzAí: não traduziu, então NÃO enviei. Seu texto foi copiado (Ctrl+V)",
                    { type: "error", timeout: 8000 });
                console.warn("[TraduzAí] envio:", erro.message);
            }
        });
        const interceptar = (modulo, metodo, formato) => BdApi.Patcher.instead("TraduzAi", modulo, metodo,
            (alvo, args, original) => envio(alvo, args, original, formato));
        interceptar(acoes, "sendMessage", FORMATOS.mensagem);
        interceptar(acoes, "editMessage", FORMATOS.edicao);
        // Anexos também passam pelo sendMessage; figurinhas têm caminho próprio.
        if (acoes.sendStickers) interceptar(acoes, "sendStickers", FORMATOS.figurinha);
        // O painel lateral de um tópico é outro canal, diferente do que está no endereço.
        const canalDe = area => {
            let no = BdApi.ReactUtils.getInternalInstance(area);
            for (let i = 0; no && i < 40; i++, no = no.return) {
                const id = no.memoizedProps?.channel?.id;
                if (id) return id;
            }
            return location.pathname.split("/")[3] || "";
        };
        const criarSeletor = () => {
            const seletor = document.createElement("select");
            seletor.className = "traduzai-idioma";
            seletor.title = "Idioma em que suas mensagens deste chat serão enviadas";
            for (const [valor, nome] of IDIOMAS_ENVIO) seletor.add(new Option(nome, valor));
            seletor.addEventListener("change", () => {
                const todas = escolhas();
                if (seletor.value) todas[seletor.dataset.canal] = seletor.value;
                else delete todas[seletor.dataset.canal];
                BdApi.Data.save("TraduzAi", "idiomasPorChat", todas);
                seletor.classList.toggle("ativo", !!seletor.value);
            });
            return seletor;
        };
        // Um seletor por caixa de texto: o chat e, se aberto, o tópico ao lado.
        const montar = () => {
            this.montagem = null;
            for (const barra of document.querySelectorAll('[class*="channelTextArea"] [class*="buttons"]')) {
                if (barra.closest('[id^="chat-messages-"]')) continue;
                const area = barra.closest('[class*="channelTextArea"]');
                let seletor = area.querySelector(".traduzai-idioma");
                const canal = canalDe(area);
                if (!seletor) barra.prepend(seletor = criarSeletor());
                else if (seletor.dataset.canal === canal) continue;
                seletor.dataset.canal = canal;
                seletor.value = escolhas()[canal] || "";
                seletor.classList.toggle("ativo", !!seletor.value);
            }
        };
        this.observadorEnvio = new MutationObserver(() => { this.montagem ||= setTimeout(montar, 100); });
        this.observadorEnvio.observe(document.body, { childList: true, subtree: true });
        montar();
    }

    stop() {
        this.ligado = false;
        this.observadorEnvio?.disconnect();
        this.observadorChave?.disconnect();
        this.chave?.remove();
        clearTimeout(this.montagem);
        this.montagem = null;
        this.desligarSelecao?.();
        BdApi.Patcher.unpatchAll("TraduzAi");
        document.querySelectorAll(".traduzai-idioma").forEach(s => s.remove());
        this.tradutor?.parar();
        this.tradutor = null;
        BdApi.DOM.removeStyle("TraduzAi");
    }

    getSettingsPanel() {
        const rotulo = document.createElement("label");
        rotulo.style.cssText = "display:flex;gap:8px;color:var(--text-default, var(--text-normal));cursor:pointer";
        const caixa = document.createElement("input");
        caixa.type = "checkbox";
        caixa.checked = !!BdApi.Data.load("TraduzAi", "traduzirDM");
        caixa.addEventListener("change", () => {
            BdApi.Data.save("TraduzAi", "traduzirDM", caixa.checked);
            this.tradutor?.atualizar();
        });
        rotulo.append(caixa, "Traduzir também mensagens privadas (DMs)");
        return rotulo;
    }
};
