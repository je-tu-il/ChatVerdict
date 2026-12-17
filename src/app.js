import { parseConversation } from './parser.js';
import { analyzeConversation } from './analyzer.js';

const PRESETS = {
    toxic: `Clara: Pourquoi tu as annulé notre soirée au dernier moment ? J'avais tout réservé...
Lucas: Mais tu te fais des films encore une fois ! J'ai jamais confirmé pour ce soir, t'es parano.
Clara: Regarde tes messages d'hier, tu m'as écrit "Vendredi 20h parfait mon cœur" !
Lucas: Bref, commence pas tes crises d'hystérie. Tu penses qu'à toi, t'es ridicule.
Clara: Je ne fais pas de crise, je te demande juste du respect.
Lucas: Laisse tomber, parle à un mur, j'ai pas le temps pour tes gamineries. Dégage.`,

    household: `Emma: Tu as encore oublié d'acheter le lait et de vider le lave-vaisselle...
Antoine: J'ai fini à 20h avec les transports bloqués sous la pluie. Je pouvais pas tout faire.
Emma: Ça fait 3 fois cette semaine, c'est toujours moi qui gère toute la logistique de l'appart !
Antoine: Je comprends que tu sois fatiguée, mais ne dis pas que je fais rien, j'ai fait toutes les machines mercredi.
Emma: Oui t'as raison pour les machines pardon, mais là je suis épuisée.
Antoine: On souffle, je commande des sushis pour ce soir et je gère la cuisine promis ?
Emma: D'accord merci ❤️ désolée d'avoir haussé le ton.`,

    flirt: `Sarah: Coucou toi ! Bien rentré hier après le restau ? 🥰
Thomas: Coucou Sarah ! Oui super bien, et encore merci pour la discussion c'était magique.
Sarah: Tellement d'accord ! Tu m'as fait mourir de rire avec ton histoire de voyage en Italie 😂
Thomas: Haha attends de voir les photos ! Tu as des plans ce week-end ? J'aimerais beaucoup te revoir.
Sarah: Rien de prévu, je me libère direct pour toi ! Dis-moi où et quand ✨
Thomas: Vendredi soir, je t'emmène dans un endroit secret que tu vas adorer ! Prends soin de toi en attendant.`,

    cold: `Maxime: Salut Léa ! J'espère que tu as passé une bonne semaine ? Tu fais quoi de beau ce soir ?
Léa: Slt rien
Maxime: Ah d'accord ! Si ça te dit on peut aller boire un verre avec les autres vers 21h ?
Léa: Non flemme
Maxime: Pas de souci, dis-moi si tu veux qu'on se cale un autre jour alors !
Léa: Ok`
};

const SVG_COPY = `
    <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
        <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </svg>
`;

const SVG_CHECK = `
    <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="20 6 9 17 4 12" />
    </svg>
`;

let copyResetTimer = null;

document.addEventListener('DOMContentLoaded', () => {
    const chatInput = document.getElementById('chatInput');
    if (chatInput) {
        chatInput.value = PRESETS.toxic;
        chatInput.addEventListener('input', () => {
            clearError();
            setActivePreset(null);
        });
    }

    initPresets();
    initAnalyzeButton();
    initDropzone();

    // Run default analysis without scrolling on initial load
    runAnalysis(PRESETS.toxic, { scroll: false });
});

function setActivePreset(presetKey) {
    const chips = document.querySelectorAll('.preset-chip');
    chips.forEach((chip) => {
        const isMatch = Boolean(presetKey) && chip.dataset.preset === presetKey;
        chip.classList.toggle('is-active', isMatch);
        chip.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });
}

function showError(message) {
    const banner = document.getElementById('inputErrorBanner');
    const textEl = document.getElementById('inputErrorText');
    if (banner && textEl) {
        textEl.textContent = message;
        banner.hidden = false;
    }
}

function clearError() {
    const banner = document.getElementById('inputErrorBanner');
    const textEl = document.getElementById('inputErrorText');
    if (banner && textEl) {
        textEl.textContent = '';
        banner.hidden = true;
    }
}

function cleanLabel(label) {
    if (!label) return '';
    return label.replace(/\s*[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F]+$/gu, '').trim();
}

function initPresets() {
    const chips = document.querySelectorAll('.preset-chip');
    const chatInput = document.getElementById('chatInput');

    chips.forEach((chip) => {
        chip.addEventListener('click', () => {
            const presetKey = chip.dataset.preset;
            if (PRESETS[presetKey]) {
                clearError();
                setActivePreset(presetKey);
                if (chatInput) {
                    chatInput.value = PRESETS[presetKey];
                }
                runAnalysis(PRESETS[presetKey], { scroll: true });
            }
        });
    });
}

function initAnalyzeButton() {
    const btn = document.getElementById('btnAnalyze');
    const chatInput = document.getElementById('chatInput');

    if (!btn || !chatInput) return;

    btn.addEventListener('click', () => {
        const text = chatInput.value.trim();
        if (!text) {
            showError('Veuillez coller une conversation ou choisir un exemple ci-contre.');
            chatInput.focus();
            return;
        }
        clearError();
        runAnalysis(text, { scroll: true });
    });
}

function initDropzone() {
    const dropzone = document.getElementById('fileDropArea');
    const dropText = document.getElementById('fileDropText');
    const fileInput = document.getElementById('fileInputUpload');
    const chatInput = document.getElementById('chatInput');

    if (!dropzone || !fileInput) return;

    dropzone.addEventListener('click', () => fileInput.click());

    dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('is-dragover');
    });

    dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('is-dragover');
    });

    dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('is-dragover');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            readFile(e.dataTransfer.files[0]);
        }
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
            readFile(e.target.files[0]);
        }
    });

    function readFile(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const content = typeof e.target.result === 'string' ? e.target.result : '';
            clearError();
            setActivePreset(null);
            if (chatInput) {
                chatInput.value = content;
            }
            if (dropText) {
                dropText.textContent = `Fichier chargé : ${file.name}`;
            }
            runAnalysis(content, { scroll: true });
        };
        reader.readAsText(file);
    }
}

function runAnalysis(rawText, { scroll = true } = {}) {
    const messages = parseConversation(rawText);
    if (messages.length < 2) {
        showError('La conversation doit comporter au moins 2 messages échangés entre 2 personnes.');
        return;
    }

    const result = analyzeConversation(messages);
    if (!result) {
        showError('Impossible de déterminer 2 participants distincts (format attendu : Prénom: Message).');
        return;
    }

    clearError();
    renderDashboard(result, messages, { scroll });
}

function renderDashboard(res, messages, { scroll = true } = {}) {
    const resultsContainer = document.getElementById('resultsSection');
    resultsContainer.style.display = 'block';

    // 1. Metric Gauges
    document.getElementById('toxicScoreValue').textContent = `${res.toxicity.score}%`;
    document.getElementById('toxicLevelBadge').textContent = cleanLabel(res.toxicity.level);
    const toxicBar = document.getElementById('toxicBarFill');
    if (toxicBar) toxicBar.style.width = `${res.toxicity.score}%`;

    document.getElementById('compatScoreValue').textContent = `${res.compatibility.score}%`;
    document.getElementById('compatVerdictLabel').textContent = cleanLabel(res.compatibility.verdict);
    const compatBar = document.getElementById('compatBarFill');
    if (compatBar) compatBar.style.width = `${res.compatibility.score}%`;

    // 2. Tribunal: Qui a tort ?
    const t = res.tribunal;
    document.getElementById('tribunalLabelP1').textContent = `${t.p1Name} (${t.p1Fault}%)`;
    document.getElementById('tribunalLabelP2').textContent = `${t.p2Name} (${t.p2Fault}%)`;

    const barP1 = document.getElementById('tribunalBarP1');
    const barP2 = document.getElementById('tribunalBarP2');
    barP1.style.width = `${t.p1Fault}%`;
    barP2.style.width = `${t.p2Fault}%`;
    barP1.textContent = t.p1Fault >= 14 ? `${t.p1Fault}%` : '';
    barP2.textContent = t.p2Fault >= 14 ? `${t.p2Fault}%` : '';

    document.getElementById('tribunalSummaryText').textContent = t.verdictSummary;

    const provocEl = document.getElementById('firstProvocationCard');
    if (t.firstProvocation) {
        provocEl.style.display = 'block';
        document.getElementById('provocationSender').textContent = t.firstProvocation.sender;
        document.getElementById('provocationType').textContent = `[${t.firstProvocation.type}]`;
        document.getElementById('provocationQuote').textContent = `« ${t.firstProvocation.text} »`;
    } else {
        provocEl.style.display = 'none';
    }

    // 3. Perspectives Fille vs Gars
    document.getElementById('filleRessenti').textContent = res.perspectives.fille.ressenti;
    document.getElementById('filleSousTexte').textContent = res.perspectives.fille.sousTexte;
    document.getElementById('filleConseil').textContent = res.perspectives.fille.conseil;

    document.getElementById('garsRessenti').textContent = res.perspectives.gars.ressenti;
    document.getElementById('garsSousTexte').textContent = res.perspectives.gars.sousTexte;
    document.getElementById('garsConseil').textContent = res.perspectives.gars.conseil;

    // 4. Flags list
    renderFlagsList(res);

    // 5. Reconciliation Message
    document.getElementById('reconciliationScriptText').textContent = res.reconciliationScript;
    const btnCopy = document.getElementById('btnCopyReconciliation');
    resetCopyButton(btnCopy);

    btnCopy.onclick = async () => {
        try {
            await navigator.clipboard.writeText(res.reconciliationScript);
            btnCopy.classList.add('is-copied');
            btnCopy.innerHTML = `${SVG_CHECK}<span>Copié dans le presse-papier</span>`;
        } catch {
            btnCopy.innerHTML = `${SVG_CHECK}<span>Sélectionnez et copiez le texte ci-dessus</span>`;
        }

        if (copyResetTimer) clearTimeout(copyResetTimer);
        copyResetTimer = setTimeout(() => resetCopyButton(btnCopy), 2500);
    };

    // 6. Styled Chat Stream Bubbles
    renderChatStream(messages, res.participants);

    if (scroll) {
        const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        resultsContainer.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
    }
}

function resetCopyButton(btnCopy) {
    if (!btnCopy) return;
    btnCopy.classList.remove('is-copied');
    btnCopy.innerHTML = `${SVG_COPY}<span id="copyBtnLabel">Copier le message d'apaisement</span>`;
}

function createFlagItem(flag, variant) {
    const item = document.createElement('div');
    item.className = 'flag-item';

    const header = document.createElement('div');
    header.className = 'flag-item-header';

    const typeSpan = document.createElement('span');
    typeSpan.className = variant === 'red' ? 'flag-type-red' : 'flag-type-green';
    typeSpan.textContent = flag.type;

    const senderSpan = document.createElement('span');
    senderSpan.className = 'flag-sender';
    senderSpan.textContent = `par ${flag.sender}`;

    header.append(typeSpan, senderSpan);

    const quote = document.createElement('div');
    quote.className = 'flag-quote';
    quote.textContent = `« ${flag.quote} »`;

    item.append(header, quote);
    return item;
}

function renderFlagsList(res) {
    const redContainer = document.getElementById('redFlagsList');
    const greenContainer = document.getElementById('greenFlagsList');
    redContainer.innerHTML = '';
    greenContainer.innerHTML = '';

    const p1 = res.participants[0];
    const p2 = res.participants[1];
    const allReds = [...res.stats[p1].redFlags, ...res.stats[p2].redFlags];
    const allGreens = [...res.stats[p1].greenFlags, ...res.stats[p2].greenFlags];

    if (allReds.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'flag-empty flag-empty-good';
        empty.textContent = 'Aucun drapeau rouge détecté. Communication respectueuse.';
        redContainer.appendChild(empty);
    } else {
        allReds.forEach((rf) => redContainer.appendChild(createFlagItem(rf, 'red')));
    }

    if (allGreens.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'flag-empty';
        empty.textContent = "Peu de marqueurs d'empathie explicites dans cet échange.";
        greenContainer.appendChild(empty);
    } else {
        allGreens.forEach((gf) => greenContainer.appendChild(createFlagItem(gf, 'green')));
    }
}

function renderChatStream(messages, participants) {
    const container = document.getElementById('chatStreamContainer');
    container.innerHTML = '';

    const firstSender = participants[0];

    messages.forEach((m) => {
        const isLeft = m.sender === firstSender;
        const bubble = document.createElement('div');
        bubble.className = `chat-bubble ${isLeft ? 'bubble-left' : 'bubble-right'}`;

        const senderEl = document.createElement('div');
        senderEl.className = 'bubble-sender';
        senderEl.textContent = m.sender;

        const bodyEl = document.createElement('div');
        const lines = m.text.split('\n');
        lines.forEach((line, index) => {
            if (index > 0) bodyEl.appendChild(document.createElement('br'));
            bodyEl.appendChild(document.createTextNode(line));
        });

        bubble.append(senderEl, bodyEl);
        container.appendChild(bubble);
    });
}
