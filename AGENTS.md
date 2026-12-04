# Cryptotracker — ontwikkelinstructies

WP5-documentatiekandidaat, niet formeel geaccepteerd of gemerged. Gebruik de aangewezen WP3/WP4-bronnen uitsluitend voor de geautoriseerde governancevoorbereiding/review; geen impliciete productie-inwerkingtreding. Bestaande geaccepteerde lokale besluiten, strengere regels en officiële app-pin blijven gelden.

## Centrale bronnen en harde grenzen
- [Normen N01–N22](https://github.com/Gertjun/PWA-Core/blob/4a420711543878e7d41659a43d876c12d4c52b9a/docs/governance/INDEX.md), [workflow](https://github.com/Gertjun/PWA-Core/blob/4a420711543878e7d41659a43d876c12d4c52b9a/docs/governance/WORKFLOW.md), [afwijkingen](https://github.com/Gertjun/PWA-Core/blob/4a420711543878e7d41659a43d876c12d4c52b9a/docs/governance/EXCEPTIONS.md); [WP4-Template-toepassing](https://github.com/Gertjun/PWA-Template/blob/87ee0708079bfc874ae05448eff2536af7ed35e9/AGENTS.md). Template is startbasis, geen vervanging van lokaal domeincontract.
- Lees de actuele [lock](pwa-core.lock.json); huidige officiële v1.6.0: [CONTRACTS](https://github.com/Gertjun/PWA-Core/blob/3cddf39ff1e145e9b6134449ab55f199d6a1c259/docs/CONTRACTS.md) inclusief 29 criteria, [DECISIONS](https://github.com/Gertjun/PWA-Core/blob/3cddf39ff1e145e9b6134449ab55f199d6a1c259/DECISIONS.md), [PLATFORM-ACCEPTANCE](https://github.com/Gertjun/PWA-Core/blob/3cddf39ff1e145e9b6134449ab55f199d6a1c259/docs/PLATFORM-ACCEPTANCE.md), [RELEASING](https://github.com/Gertjun/PWA-Core/blob/3cddf39ff1e145e9b6134449ab55f199d6a1c259/docs/RELEASING.md). Bij pinwijziging opnieuw exact contract verifiëren; geen automatische upgrade of nieuwe opt-in. D23–D25/N06/N17 feitelijk gebruik van gedeelde schil/navigatie en koppelflow aantonen, alle toepasselijke veiligheidsvoorwaarden behouden.
- Frameworkloos, modulair, offline-first; Nederlands in UI en begrijpelijke communicatie, Engels in technische namen. Eerst uitleg/voorstel en akkoord bij ontwerpvragen of bestaande data/schema/risico/afwijking. Bescherm app-identiteit, encryptie en gegevensintegriteit: geen gevoelige appdata buiten versleutelde opslag, geen gebruikersdata of tokens in logs, code, tests, screenshots of artifacts; synthetische fixtures. Behoud passkeys, terugval, herstel- en multi-device-/offlinepoorten. App-eigen technische details hieronder en in [ARCHITECTUUR](ARCHITECTUUR.md).
- Preflight actuele main, actieve branches/PR's, releases, issues, CI, [README](README.md), [ROADMAP](ROADMAP.md), [DECISIONS](DECISIONS.md), [CHANGELOG](CHANGELOG.md). Geen direct main-push, force-push, merge, release, tag, publicatie, instellingenwijziging, branchverwijdering, productiegegevens/SyncData of versoepeling zonder toepasselijke expliciete toestemming. Geen toegang tot externe Claude-kopieën afdwingen of synchroniseren; IR08 blijft open. Oude externe HTML/UX-richtlijnen niet als bewezen gelezen behandelen: indien relevant en niet toegankelijk, stop geraakt werk en meld ontbrekende bron. GitHub is leidend. Geen nieuwe norm afleiden uit historische tekst.
- Lokale verplichte tests/releasevolgorde hieronder blijven gelden. Alleen documentatie: geen runtime-/cacheversie of nieuwe runtime-CI waar bestaand beleid dit toestaat; de later vereiste PR en checks niet omzeilen. Geen nieuwe runtimewijziging vanuit WP5. Bij conflict of ontbrekende bron stop geraakt werk en meld beide refs.

## Lokale domein- en acceptatiegrenzen
Behoud D3/D70–D74 en onafhankelijke financiële referenties in [FINANCIAL-REFERENCE-CASES](docs/FINANCIAL-REFERENCE-CASES.md): FIFO per portefeuille, waardering, kasstromen, koerskwaliteit en onvolledige historie; geen stille legacy-opruiming. D64/D75/D85 inclusief exacte volledige Tests en Core op releasehead blijven leidend. IR02/W52 (IR03) en fysieke W49/W55 blijven open; geen eigen cryptografie. D67 en toepasselijke D69/Core D25 blijven gelden.
Lees [lokale fasevalidatie](docs/PWA-FASE-8.md) met historische refs en beperkingen; geen nieuwe PASS afleiden. IMP T5, WP9.6/WP9.10 en toepasselijke uitzonderingen blijven zoals geaccepteerd; afzonderlijke deploymentcontrole en praktijkacceptatie.

## Behouden lokale werkafspraken
Onderstaande regels zijn uit de vorige CLAUDE-ingang overgebracht; de lokale testcommando's, releasevolgorde en bijzondere werkafspraken blijven behouden. Waar oude toolnamen, commando's, bronstatus of externe projectkopieën niet toepasbaar zijn, geldt de conflictstop hierboven; geen extra bevoegdheid. Gedeelde regels worden niet als tweede centrale norm uitgelegd.

## Aan het begin van een sessie
1. Lees het blok **Stand** in **`README.md`**, **`ROADMAP.md`** (open punten en wensen), **`ARCHITECTUUR.md`** (opbouw, code-indeling, conventies, stijl) en **`DECISIONS.md`** (eerdere besluiten). In het claude.ai-project staan kopieën onder `claude/`.
2. Lees daarna alleen de code die je voor de vraag nodig hebt. Zoek in `app.js` op functienaam (zie ARCHITECTUUR §3); lees niet het hele bestand.
3. Lees **niet** de volledige chatgeschiedenis of de hele `CHANGELOG.md`. De bovenste paar versies in de changelog zijn genoeg.
4. Bij HTML/CSS: volg `html-best-practices.md` uit het claude.ai-project.
5. Controleer de actuele main en lokale werkbranch; gebruik de bestaande app-eigen branchconventie voor reguliere ontwikkeling, afzonderlijke governancebranch voor WP5. Vraag geen extra schrijfrechten zonder toestemming.

## Tijdens het werk


- **Ontwikkelbundels en fasevalidatie (D75):** afzonderlijke traceerbare commits binnen dezelfde concept-PR; lichte syntax/Node-controles tijdens ontwikkeling, volledige regressie en Core-validatie bij ready for review of handmatige workflowstart. Voor risicovolle wijzigingen zo nodig eerder volledige validatie. Alleen documentatie vereist geen afzonderlijke functionele acceptatierun; bundel die met de fase. Een overgeslagen job is nooit bewijs van geslaagde regressie. Controleer de daadwerkelijk uitgevoerde volledige jobs op de actuele PR-head vóór merge. Bij nieuwe commits na acceptatie opnieuw volledig valideren. Main-pushcontrole blijft voorlopig als vangnet; geen branchprotectie aanpassen zonder verificatie. Geen merge of release zonder expliciet akkoord.
- **Versie- en releaseprocedure (D85):**
  1. ontwikkel op eigen featurebranch/concept-PR; voer passende gerichte tests uit;
  2. bundel definitieve code, documentatie, testregistratie en versie/cache via `tools/release.py` vóór volledige CI;
  3. zet PR ready for review; controleer één volledige Tests en Core op exacte releasehead; herhaal bij falen of relevante wijziging;
  4. **niet mergen, releasen of deployen zonder expliciet akkoord** op die head;
  5. na merge main-controles en Pages verifiëren; acceptatiedocumentatie apart zonder nieuwe appversie. Verwijder afgeronde wensen met `tools/wish.py`; gedeeltelijke wensen blijven open.
- **Een wijziging alleen aan de documenten** (README, ROADMAP, ARCHITECTUUR, DECISIONS, CLAUDE.md) krijgt geen nieuwe appversie.
- **Vóór iedere codecommit:** controleer de syntaxis van de daadwerkelijk te committen JavaScript-bestanden (voor `app.js` en `sw.js`: `cd tests && npm run test:syntax`; voor gewijzigde JS/MJS-bestanden ook `node --check <bestand>`). Bij een geautomatiseerde tekstvervanging moet vervangende code letterlijk worden ingevoegd, bijvoorbeeld via een vervangingsfunctie in plaats van een vervangingsstring. Stop bij een syntaxisfout; start geen volledige browserregressie voordat de controle slaagt.
- **Bij een nieuw bestand of een nieuwe map:** noem het in de samenvatting.
- **Screenshots:** controleer het versienummer in Instellingen, want een oude versie uit de cache was eerder de oorzaak van een "bug".
- **Vóór elke release** (zie ook `tests/README.md`):
  - `cd tests && npm ci && npx playwright test` (lokaal met `CHROMIUM_PATH=/opt/pw-browsers/chromium`);
  - `npx html-validate ../index.html`;
  - waar zinvol een screenshot op telefoon (390 px) en laptop (1440 px).
- Ga je in tegen een besluit uit `DECISIONS.md`? Zeg dat en vraag het eerst.

## Aan het eind van een sessie (altijd)
1. Het blok **Stand** in **`README.md`** overschrijven met de stand van nu (versie, wat is getest, wat nog niet). Geen sessielog: de geschiedenis staat in `CHANGELOG.md`.
2. **`ROADMAP.md`**: nieuwe open punten, praktijktests en wensen met het volgende vrije W-nummer; afgeronde punten eruit.
3. **`DECISIONS.md`**: een nieuw `D<n>`-besluit voor elke keuze die een volgende sessie moet kennen. Oude besluiten pas je niet aan; een nieuw besluit vervangt een oud ("vervangt D8").
4. **`ARCHITECTUUR.md`**: alleen als de structuur, conventies of stijl veranderden, bijvoorbeeld bij nieuwe functies, opslag, breakpoints of kleuren.
5. Neem bijgewerkte documenten op in de eigen branch en latere PR; externe projectkopieën alleen na afzonderlijk geautoriseerde IR08-afstemming (WP6/WP7).

## Migratietrace
[Oorspronkelijke CLAUDE.md](https://github.com/Gertjun/Cryptotracker/blob/1850281b1072d0a03e99284b5a5a847d2e58207b/CLAUDE.md), exacte basis. Alle niet hieronder genoemde oorspronkelijke regels zijn tekstueel overgebracht naar de lokale sectie; oude bron blijft intact in Git. Geraakte regels (1-based):
- Regel 1: titel → AGENTS.
- Regel 8: toegang/branch → preflight, geen automatische bevoegdheidswijziging.
- Regel 11: taal/ontwerpstop → centraal kader.
- Regel 12: taal/ontwerpstop → centraal kader.
- Regel 35: externe projectkopie → IR08, overige sessieafronding behouden.
