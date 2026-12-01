# CLAUDE.md – werkafspraken voor Claude

## Aan het begin van een sessie
1. Lees het blok **Stand** in **`README.md`**, **`ROADMAP.md`** (open punten en wensen), **`ARCHITECTUUR.md`** (opbouw, code-indeling, conventies, stijl) en **`DECISIONS.md`** (eerdere besluiten). In het claude.ai-project staan kopieën onder `claude/`.
2. Lees daarna alleen de code die je voor de vraag nodig hebt. Zoek in `app.js` op functienaam (zie ARCHITECTUUR §3); lees niet het hele bestand.
3. Lees **niet** de volledige chatgeschiedenis of de hele `CHANGELOG.md`. De bovenste paar versies in de changelog zijn genoeg.
4. Bij HTML/CSS: volg `html-best-practices.md` uit het claude.ai-project.
5. Koppel de GitHub-repository `Gertjun/Cryptotracker` met schrijfrechten (`add_repo` met `access: push`; de Claude GitHub-app is geïnstalleerd). Haal vóór het pushen eerst `git fetch origin main` en zet je werk erbovenop.

## Tijdens het werk
- **Antwoord:** in het Nederlands, kort en zonder vakjargon, want Geert heeft geen IT-achtergrond.
- **Vraagt hij "hoe zou je …" of "implementeer het nog niet":** leg het uit en **wacht op akkoord**. Bouw pas als hij "bouw het in" of iets dergelijks zegt.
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
5. Neem de bijgewerkte documenten op in de featurebranch en PR. **Merge niet zonder afzonderlijk expliciet akkoord.** Werk daarna ook het claude.ai-project bij via Projects-tool, `project_write` met `local_path`, paden `claude/README.md`, `claude/ROADMAP.md`, `claude/DECISIONS.md` en `claude/ARCHITECTUUR.md`.
