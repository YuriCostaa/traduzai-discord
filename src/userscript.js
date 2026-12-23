(function () {
    if (!GM_getValue("consentiu", false)) {
        if (!window.confirm(AVISO)) return;
        GM_setValue("consentiu", true);
    }

    const estilo = document.createElement("style");
    estilo.textContent = CSS;
    document.head.append(estilo);

    const buscar = url => new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: "GET",
                url,
                timeout: 10000,
                onload: r => {
                    try {
                        resolve({ status: r.status, json: r.status === 200 ? JSON.parse(r.responseText) : null });
                    } catch (e) {
                        reject(e);
                    }
                },
                onerror: () => reject(new Error("sem conexão")),
                ontimeout: () => reject(new Error("tempo esgotado"))
            });
        });

    ligarSelecao(buscar);
    const tradutor = criarTradutor({
        buscar,
        emDM: () => location.pathname.startsWith("/channels/@me"),
        opcoes: () => ({ traduzirDM: GM_getValue("traduzirDM", false) })
    });

    GM_registerMenuCommand("Ligar/desligar tradução de DMs", () => {
        const novo = !GM_getValue("traduzirDM", false);
        GM_setValue("traduzirDM", novo);
        window.alert(`Tradução de DMs ${novo ? "ligada" : "desligada"}.`);
        tradutor.atualizar();
    });

    tradutor.iniciar();
})();
