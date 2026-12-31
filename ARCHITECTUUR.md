# ARCHITECTUUR – Crypto Portfolio

Vaste kennis over de app: opbouw, code-indeling, conventies en stijlkeuzes. Dit verandert zelden; werk het bij als de structuur verandert. De stand van nu staat in `README.md`, wat er nog moet in `ROADMAP.md`, de besluiten in `DECISIONS.md`.

---

## 1. Wat is het

- Persoonlijke crypto-portfoliotracker als **PWA**, in de stijl van de Delta-app van eToro, met ongerealiseerde winst per munt en per transactie (FIFO).
- **Gehost op GitHub Pages**, te installeren op het beginscherm van iPhone, iPad en laptop.
- **Gegevens:** lokaal in de browser, en optioneel versleuteld (AES-256-GCM) gesynchroniseerd naar één bestand in een privé-GitHub-repository.
- **Koersen:** van de CoinGecko-API (gratis, optioneel met Demo-sleutel).
- **Geen eigen server.** Alles draait in de browser.
- **Eigenaar:** Geert, Nederlandstalig, geen IT-achtergrond. Claude werkt in de repository via een eigen branch en pull request; Geert geeft akkoord voordat iets naar `main` gaat (D64).

## 2. Bestanden

| Bestand | Inhoud |
|---|---|
| `index.html` | Alle HTML-skelet en **alle CSS** (in één `<style>`), CSP-meta, laadt `app.js` en `js/bootstrap.js`. |
| `app.js` | App-schermen, datamodel, berekeningen en app-specifieke samenvoegfunctie `merge()`; geen framework of build-stap. |
| `js/config.js` | Appnaam, versie, vastgepinde PWA-Core-versie en instellingen voor de kern (opslagprefix, sync-vertraging, minimale wachtwoordlengte, PBKDF2-rondes). |
| `core-manifest.json`, `pwa-core.lock.json` | Lijst en SHA-256-controles van de vastgepinde Core-bestanden, en de vastgepinde Core-release. |
| `css/base.css` | Basisstijl van PWA-Core (in de manifestlijst). Wordt sinds D67 geladen als laag `core` voor de kopbalk en de navigatie; de rest van de app-stijl staat in `index.html`. |
| `icons/icon-192.png` | Kopie van `icon-192.png` op het pad dat de navigatie van PWA-Core gebruikt (D67). |
| `js/bootstrap.js` | Start de PWA-Core-runtime, maakt de navigatie van Core (`setupNav()`) en koppelt die aan de bestaande app-UI. |
| `js/core/runtime.js` / `js/core/legacy-adapter.js` | Brug tussen de bestaande Cryptotracker-UI/datamodel en de gedeelde PWA-Core-kluis. |
| `js/core/` | Vastgepinde PWA-Core-modules; de allowlist en SHA-256-controles staan in `core-manifest.json`, de releasepin in `pwa-core.lock.json`. Cryptotracker gebruikt `js/core/pairing-ui.js` en `pair.js` voor v3-QR/tekstkoppeling via `runtime.js`. De v3-code bevat volledige toegang (datasleutel en GitHub Sync-instellingen); wachtwoord, passkey, appgegevens en CoinGecko-sleutel worden niet rechtstreeks in de code opgenomen. Oude v2-codes blijven bruikbaar. App-specifieke modules staan buiten de Core-allowlist. |
| `js/financial-reporting.js` | Pure reducers voor periodeafsluiting, staking en FIFO-houdtijd; gebruikt bestaande financiële modules via app.js. Ontvangstclassificatie blijft in de notitie. |
| `sw.js` | Service worker: offline-cache, netwerk eerst met `cache: 'no-cache'`. Cache-naam = versienummer. |
| `manifest.json`, `icon*.png`, `icon.svg` | PWA-manifest en iconen. |
| `README.md` | Voorpagina van de repository op GitHub: wat de app doet, installeren, gegevens en privacy. Werk bij als er een grote functie bijkomt. |
| `CHANGELOG.md` | Alle versies, nieuwste bovenaan, in het Nederlands. |
| `ROADMAP.md` | Open punten, praktijktests en nog niet ingebouwde wensen (W1, W2, …; nummers liggen vast). |
| `ARCHITECTUUR.md` / `DECISIONS.md` / `CLAUDE.md` | Vaste kennis (dit bestand), besluitenlogboek, werkafspraken voor Claude. |
| `tests/` | Playwright-tests, nep-CoinGecko, test-export (zie `tests/README.md`). |
| `.github/workflows/tests.yml` | Draait de tests bij elke push. |
| `tools/release.py`, `tools/wish.py` | Versie uitbrengen; punt van de roadmap halen. |

### Aansluiting op PWA-Core en verschillen met de andere apps

- **PWA-Core** regelt de kluis, opslagwachtrij, versleuteling, synchronisatie, sessievergrendeling en apparaatkoppeling (D57–D61). De bestanden in `core-manifest.json` zijn vastgepind: pas ze hier niet aan. Een fix daarin hoort in de repository PWA-Core en komt hier binnen via een nieuwe vastgepinde release (D60). `js/core/runtime.js` en `js/core/legacy-adapter.js` staan niet in het manifest en zijn van deze app.
- **Niet gebouwd op de PWA-template** (D36): geen `ctx.update`, geen `app.migrate()` of `SCHEMA`, geen `saveFile()`. Schermen, datamodel, berekeningen en `merge()` zitten in `app.js`.
- **Bedragen** zijn gewone getallen in euro (geen centen).
- **Lijstitems** hebben `id` en `mod` (geen `createdAt`/`updatedAt`); verwijderen gaat via een grafsteen (`del:true` of `deleted[]`), nooit echt uit de lijst.
- **Gegevensversie:** verhoog `DATA_V` als een oudere appversie nieuwe gegevens niet goed kan samenvoegen (D32).
- **Bestanden aanbieden** (back-up, CSV): via `download()` in `app.js` (D33).
- **Nieuw bestand:** voeg het toe aan `PRECACHE` in `sw.js`, anders werkt het niet offline.
- **Versie uitbrengen:** `python3 tools/release.py <major|minor|patch> tekst.md` werkt `APP_VERSION` in `app.js`, `version` in `js/config.js`, de cache-naam in `sw.js` en de CHANGELOG bij (zie `CLAUDE.md`). De test `core-version-status.spec.mjs` controleert dat `app.js` en `js/config.js` hetzelfde versienummer hebben.

## 3. Code-indeling van `app.js` (waar zit wat)

Zoek op de functienaam; de volgorde in het bestand is ongeveer zoals hieronder.

- **Opslag (localStorage):** `cpt.data` (gegevens), `cpt.settings` (per apparaat), `cpt.prices`, `cpt.charts`, `cpt.fx`, `cpt.fng`, en versleuteld `cpt.lock`, `cpt.vault`, `cpt.vcharts` als de app-vergrendeling aan staat.
- **Gegevensmodel `data`:**
  - `txs` (transacties), `deleted` (grafstenen van verwijderde id's), `cfg` (o.a. `cgKey` en `hcols`), `hist` (eigen koersarchief: `hist[coinId][dagnummer]=[ts,prijs]`);
  - de lijsten `watch`, `alerts`, `goals`, `plans`, `portfolios`, `allocs`. Elk item heeft `id`, `mod` (tijdstip) en eventueel `del:true`.
  - Een transactie heeft o.a. `type` (`buy`, `sell`, `deposit`, `withdraw`, `receive`, `transfer`, `other`), `coinId`, `qty`, `price`, `fee`, `date`, `acct` en `pf` (portefeuille; leeg = hoofdportefeuille).
- **Synchronisatie:**
  - Bij wijziging van eigenaar, repository, branch of pad vervalt de oude synchronisatiebevestiging vóór het opslaan van de nieuwe bestemming. Tijdens actieve synchronisatie, koppeling of herstel wordt een wijziging geweigerd; alleen een tokenwissel op dezelfde bestemming bewaart de eerdere bevestiging. De bestaande adapterwachtrij, herstelgrenzen en lokale administratieve mutatietijd blijven leidend.
  - In Core-modus regelt `js/core/runtime.js` de app-brug en `js/core/sync.js` de gedeelde PWA-Core-synchronisatie. De GitHub-bestandsha voorkomt dat een verouderde upload een nieuwere remote versie overschrijft; bij conflict leest Core opnieuw, voegt samen en probeert opnieuw.
  - `merge()` en `mergeList()` in `app.js` blijven app-specifiek: transacties, portefeuilles, allocaties, koershistorie, watchlists, alerts, doelen en plannen.
  - Nieuwste `mod` wint. Bij gelijke tijdstippen is de keuze deterministisch; verwijderingen winnen. `cfg` voegt bij gelijke tijdstippen verschillende velden samen en kiest bij hetzelfde veld deterministisch.
  - `js/core/legacy-adapter.js` vertaalt de oude `deleted[]`/`del:true`-verwijdermarkeringen naar de PWA-Core-ledger. Tombstones blijven behouden zolang actieve apparaten ze nog niet hebben bevestigd.
  - `encryptObj`/`decryptObj` in de legacy-laag blijven beschikbaar voor oude gegevens en read-only import. Core gebruikt de eigen vault-/crypto-modules; PBKDF2 600k (`KDF_IT`; zonder `it` 250k) + AES-GCM (D56).
  - De oude synchronisatiecode blijft uitsluitend als compatibiliteits-/fallbackpad aanwezig; Core-modus gebruikt die niet voor remote writes.
  - **Gegevensversie:** `DATA_V` en `data.v`; `isTooNew()`, `tooNew` en `showTooNew()` stoppen het synchroniseren als de gegevens van een nieuwere app-versie zijn (D32). `merge()` neemt onbekende onderdelen mee.
  - **Tabbladen:** `otherTab()` (storage-event) voegt wat een ander tabblad opslaat samen met de eigen gegevens (D31).
- **Portefeuilles:** `TX()` geeft de transacties van de gekozen portefeuille (`curPf()`, `'__all'` = alles samen). Gebruik voor weergave en berekening altijd `TX()`, niet `data.txs`.
- **Berekeningen:**
  - `computeCoin(id)`: FIFO per munt, met `lotMap`, `sellInfo`, `unrealPct` enz.
  - `coinStates(id)`: verloop in de tijd.
  - `portfolio()`: totalen.
  - `cashEffect()`: effect op cash en netto gestort.
- **Weergave-eenheid (€/$/₿):**
  - `UNIT_ON`, `inUnit(fn)` en `inEUR(fn)`; `money()` rekent om.
  - `K(t)` is de bitcoinfactor op tijdstip t: aankopen tellen tegen de bitcoinkoers van dat moment.
  - Analyse, formulieren en calculators zijn altijd in euro (`inEUR`).
- **Schermen:**
  - `render()` → `renderInner()` → `renderHome()` / `renderCoin()` / `renderTxs()` / `renderReports()` / `renderSettings()` (het scherm Analyse, voorheen Rapporten).
  - Hash-routes: `#coin/<id>`, `#transacties`, `#analyse/<tab>` met de tabbladen rendement, vergelijken, plannen en administratie, en `#instellingen`. `fixOldHash()` zet oude adressen (`#rapporten/…`, tabblad `analyse`) om naar de nieuwe.
  - **Schil uit PWA-Core (D67):** kopbalk en navigatie zijn die van PWA-Core zelf, net als in Energieverbruik, Games Backlog en MW4. **Maak ze niet na in de eigen CSS**: een nieuwe Core-versie past ze vanzelf aan.
    - `index.html` laadt `css/base.css` als cascadelaag `core` (`@layer core, inhoud; @import url("css/base.css") layer(core);`). De eigen CSS van de app is niet gelaagd en gaat dus altijd voor. De laag `inhoud` zet de Core-regels terug (`all:revert`) in `#view`, `#sheet`, `#toast` en `.fab`, behalve in iconen (svg): daar geldt alleen de eigen opmaak. Andersom zet `all:revert-layer` eigen regels (zoals `.icon-btn`, `button`) in `#topbar` en `.app-nav` terug naar Core.
    - Opbouw: `#screen-app` > `header.app-header#topbar` + `nav.app-nav` (gemaakt door `createNav()` uit `js/core/nav.js`, in `js/bootstrap.js` als `window.coreNav`) + `main.app-main#view`. De nav is één element: tabbalk onderin (telefoon), tabbladen onder de kopbalk (iPad rechtop), inklapbare zijbalk (laptop; `cpt:nav-collapsed`, per apparaat). Het icoon in de zijbalk staat op `icons/icon-192.png` (pad van Core).
    - Schermen in de nav: `home` (Overzicht), `txs` (Transacties), `reps` (Analyse) en `settings` (Instellingen, voegt Core zelf toe). Een tik roept `onChange` aan, die de hash-route zet; `render()` roept `syncCoreNav(id)` aan om de nav gelijk te zetten (zonder `onChange`, via `window.__navSync`). Een munt-pagina hoort bij Overzicht; een tik op Overzicht gaat daar terug naar `#`.
    - **Kopbalk** (`topbarHTML()`): `.app-header-inner` met `.app-brand` (icoon, `.app-title`, `.app-brand-version`), `h1.app-screen-title` (de kop van elk scherm; op telefoon en iPad alleen voor schermlezers, op de laptop zichtbaar zoals in Core) en `.header-actions`: synchronisatie (`headerSyncHTML()`, `.sync-btn[data-state]` met `.sync-dot`, zoals Core), slotje, oogje en `.header-add` (+ Transactie, alleen laptop; telefoon en iPad hebben de `.fab`).
    - Koppeling met de kleuren: `--surface`, `--surface-2`, `--border`, `--ok`, `--danger`, `--warn` wijzen naar de eigen thema-variabelen; lichte thema's zetten `--accent-text` voor genoeg contrast in de nav.
  - **Overzicht:** het blok naast de grafiek (Waarde crypto, Geïnvesteerd, …) heeft de klasse `.not-phone` (verborgen onder 700 px). De regel `#heroSub` onder de totale waarde heeft vanaf 700 px de klasse `.rest` (onzichtbaar, ruimte blijft) en verschijnt alleen tijdens het aanwijzen van de grafiek; op de telefoon staat hij altijd.
  - **Transacties op de telefoon:** zoekveld + knop Filter (`data-act="txfilt"`, `txOpen`); filters (`.tx-more`) en totalen (`.tx-sum`) staan in `.txp.open`. Eén regel `.tx-brief` met aantal en gerealiseerd. Vanaf 700 px staat alles open.
  - **Munt-pagina** (`.coin-page`): onder 1000 px is `.coin-grid` `display:contents`, zodat de transacties (`.coin-txs`) vóór de rekenhulpen (`.coin-tools`) staan.
- **Portfoliografiek:**
  - `portfolioSeries(range,unit)` geeft punten `[t, waarde, geïnvesteerd|netto gestort, gerealiseerd, {v,cash,inv,real,coins,pxs,costs}]`.
  - Tekenen: `paintPf()` voor € Totaal en `paintAssets()` voor € per munt, % per munt en % Totaal.
  - Overige onderdelen: `txDots()` (aan-/verkoopstippen met venstertje), `pfHover()` (muis, vinger en toetsenbord), `renderPfZoom()`/`drawPfZoom()` (vergroot venster).
  - De periodes staan in `PRANGES`: 1U, 4U, 24U, 1W, 1M, 3M, 1J en Max.
- **Tabel Bezittingen (laptop):** `holdingsTable()` tekent de kolommen uit `HCOLS` in de volgorde van `holdCols()`. De keuze (volgorde en verborgen kolommen) staat in `data.cfg.hcols = {order, hide}` en synchroniseert mee; geen `hcols` = standaard. Blad: `openHoldCols()`, verplaatsen `moveHoldCol()`, opslaan `setHoldCols()`. Munt staat altijd vooraan. Een nieuwe kolom voeg je toe aan `HCOLS`; bij bestaande keuzes komt hij vanzelf achteraan.
  - Kolommen met `off:true` (4 uur, 1 jaar) staan standaard uit; `hcols.show` onthoudt welke je aanzette. Een nieuwe kolom komt in een bewaarde volgorde op zijn standaardplek (na zijn voorganger in `HCOLS`).
  - **1 uur** en **1 jaar** komen uit dezelfde CoinGecko-aanvraag als 24 uur (`price_change_percentage=1h,24h,7d,30d,1y`, in `prices[id].m.ch1h/ch1y`). **4 uur** geeft CoinGecko niet: `ch4h(id)` rekent hem uit de 24-uursgrafiek (`chartCache[id+'|1']`); `need4h()` haalt die op de achtergrond op, alleen als de kolom aan staat.
  - **Telefoonlijst** (`ul.list.only-m` in `renderHome()`): onder elke munt `.mkt-chg` met vier vaste waarden 1u, 24u, 7d en 30d (D38); onder 360 px twee regels.
  - De **Volglijst** gebruikt op de laptop dezelfde tabel (`holdingsTable(rows,true)`, rijen uit `watchRow()`: aantal, waarde, geïnvesteerd en resultaat 0, gem. prijs –), met een eigen sortering via de kolomkoppen: `watchSorted()` met `settings.wsort = {k, d:'desc'|'asc'}`, knoppen `data-wsort`; alleen kolommen met `ws:1` in `HCOLS` (en Munt) zijn klikbaar (D28).
- **Tabellen passend maken: `fitTables()`** (na elke `render()` en bij `resize`). Bezittingen en Volglijst vormen één groep met dezelfde kolombreedtes; elke andere `table.tbl` (Transacties, transacties op de munt-pagina) staat op zichzelf. Het meet de breedte die de inhoud nodig heeft (`width:max-content`). Past dat niet, dan krijgen de cellen van kolommen met `data-p` de klasse `.c-off` (verborgen), hoogste `data-p` eerst, tot het past; daaronder staat een `.fit-note` met de verborgen kolommen. Kolommen zonder `data-p` blijven altijd staan. Prioriteiten: `p` in `HCOLS`, en `TXH` (gedeelde kolomkoppen van beide transactietabellen). Alleen als het daarna nog niet past, krijgt `.tbl-wrap` de klasse `.scroll` en schuift de tabel opzij. Anders is de overloop `clip`, zodat de kolomkoppen (`position:sticky`) bovenin blijven staan bij scrollen.
- In tabellen staat de munt als **ticker** (BTC) met de volledige naam in `title` en `sr-only`; de kolom Aantal heeft geen muntsymbool. De kolom Broker · notitie (`noteCell()`) kapt af met de volledige tekst in `title`.
- **`data.cfg`** is één object met wijzigingstijdstip `mod`. Bij verschillende tijdstippen wint de nieuwste versie; bij gelijke tijdstippen worden niet-conflicterende velden samengevoegd en wordt een botsing op hetzelfde veld deterministisch opgelost. Wijzig het altijd met `{...data.cfg, …, mod:Date.now()}`.
- **Koersgrafiek op de munt-pagina:** `drawChart(c)`. Gebruikt dezelfde opbouw als de portfoliografiek (`.pc`, `.pc-plot`, `.pc-axis`) en dezelfde y-as-hulpjes `axisTicks()` en `tickLbl()`.
- **Rendementskalender:** `calCard()` met `retRange(u,from,to)`; periode in `settings.calU` (dag/week/maand/jaar), bladeren met `data-cal` via `settings.calMonth` (dag) of `settings.calYear` (week, maand).
- **x-as:** `xAxisRow(t0,t1,aw)` zet 5 tijdstippen onder een grafiek (`.pc-xr`, met `margin-right` = breedte y-as); `xFmt()` kiest tijd, dag of maand op basis van de lengte. Het vergrote venster gebruikt nog `.pc-x` met `xLbl()`.
- **CoinGecko:**
  - `cg(path,low)`: wachtrij (via `cgGo()`, hooguit 2 tegelijk) met een emmer van 6 verzoeken, daarna 15 per minuut (met sleutel 10 en 30 per minuut), globale pauze bij 429. `low` = achtergrondwerk: wacht zolang er een gewoon verzoek is en neemt alleen een klaarliggend verzoek uit de emmer, zodat de koersupdate altijd voorgaat (D45).
  - `portfolioSeries()` vraagt alleen grafieken op voor munten die je in de periode had; `collectHistory()` alleen als het archief achterloopt.
  - `fetchChart()` gebruikt een cache (`chartTtl`) en voegt gelijktijdige gelijke verzoeken samen.
  - Tests zetten `globalThis.__cgFast=true`.
- **Marktsentiment (W24, D41):** `refreshFng()` haalt de angst- en hebzuchtmeter van `api.alternative.me/fng/?limit=8` (hooguit één keer per uur, na een fout pas na 10 minuten) en bewaart die in `localStorage` `cpt.fng` (`{ts, pts:[[tijd, waarde, klasse]]}`, openbare gegevens, onversleuteld). `fngCard()` tekent het blok `#fngCard` in `.side-col` op het Overzicht: stand nu, balk (rood → geel → groen), gisteren en vorige week. Uit te zetten met `settings.fng=false` (per apparaat, Instellingen › Weergave); dan geen verbinding. Tests: `routeFng()` in `tests/mock.mjs`.
- **Inzicht (3.25.0):**
  - Break-even: `beNeed(c)`; regel `.be-note` op de munt-pagina en kolom `be` in `HCOLS` (standaard uit).
  - Bijdrage per munt: `ctbCard()` in Analyse › Rendement, met `coinContrib(from,to)`, `ctbStart()`/`ctbNext()` (ook kwartaal) en `settings.ctbU`/`ctbAt`; bladeren met `data-act="ctbnav"`.
  - Meebewegen met bitcoin: `betaCard()` in Vergelijken, met `btcBeta(reeks, bitcoinMap)` op dezelfde dagkoersen als Risico (`dailySeries`, `pfRiskSeries`, `riskLoad`).
  - Munten vergelijken: `cmpCard()` in Vergelijken, `cmpOpts()`, `coinNameOf()`, `settings.cmpIds`/`cmpR`; keuzelijsten `data-act="cmpsel"` (change-event).
  - Overzicht indelen: `HOME_BLOCKS`, `homeBlocks()`, `setHomeBlocks()`, `homeBlocksHTML(H)` in `renderHome()`; blad `openHomeBlocks()`, verplaatsen `moveHomeBlock()`; `settings.home = {order, hide}` (per apparaat). Een nieuw blok op het Overzicht: toevoegen aan `HOME_BLOCKS` en aan het object `H` in `renderHome()`.
- **Overige functies:**
  - Doelen, vaste inleg (`planDo`), doelverdeling (`allocCard`), wat-als (`whatIfCard`), risico (`riskCard`), gemiddelde-prijs-calculator (`avgCalcCard`), verkoopsimulator (`sellSimCard`);
  - eerdere versie terugzetten (`openVersions`), koppelcode (`makePairCode`/`readPairCode`), app-vergrendeling met passkey (WebAuthn PRF) en herstelwachtwoord. Passkeys: `addPasskey()` (nieuw), `reusePasskey()` (bestaande uit het wachtwoordbeheer, zonder `allowCredentials`), keuzeblad `pkSheet()`; nieuwe koppelingen gebruiken het vaste invoergeheim `PK_SALT` (D55).
- **Wachtwoordvelden:** altijd via `pwField(id,label,attrs,meter,lblCls)`, met oogje (`pwEye`) en optioneel sterkte-indicator (`pwStrength`); nieuwe wachtwoorden minimaal `PW_MIN` (D29).
- **Bestanden bewaren:** `download(naam,tekst|Blob,mime)`: deelmenu op aanraakschermen, anders download (D33). Met vergrendeling krijgt `body` de klasse `.shield` als de app verborgen is.
- **Updates:** `showUpdate()` toont "update beschikbaar" naast de appnaam (laptop) of een melding bovenin (telefoon).

## 4. Conventies

- **Taal:** alle tekst in de app en de documentatie is Nederlands. Bedragen schrijf je als `€ 1.234,56`.
- **HTML/CSS/a11y:** volg `html-best-practices.md` (in het claude.ai-project): WCAG 2.2 AA, native elementen eerst, geen inline event handlers en strikte CSP (`script-src 'self'`).
  - Dynamische `style=""` met posities is toegestaan; `style-src` staat `'unsafe-inline'` toe.
  - Formulieren staan in `form.js-form` met zichtbare labels; fouten toon je met `fieldErr(id, tekst)`.
  - Bladen zijn een `<dialog>` via `openSheet()` en hebben altijd een sluitknop.
  - **Instellingen** is een eigen scherm (`#instellingen`, D37/D46): `renderSettings()` tekent het. `.set-wrap` met links `.set-nav` (lijst uit `SETSECS`, `setNavHTML()`, stand per onderdeel via `setSecStatus()`, bijwerken met `updSetNav()`) en rechts `.set-panes` met per onderdeel een `.set-pane[data-pane]` vol `section.card`-blokken met `h2`. `showSetSec(k)` wisselt (klasse `.on`, `settings.setSec`). Op de telefoon is de lijst verborgen en staan alle blokken onder elkaar. Nieuw blok: zet het in het passende `pane(...)`; nieuw onderdeel: voeg het toe aan `SETSECS` en `setSecStatus()`. `openSettings()` opent of ververst het scherm. `render()` bouwt het niet opnieuw op als het al in beeld is. `syncInfoHTML()` (`#setSync`) wordt bijgewerkt door `updBadges()`.
- **Passen op het scherm:** tabellen en grafieken krijgen geen schuifbalk opzij (getest in `tests/specs/fit.spec.mjs`). Gebruik tickers in plaats van lange namen, en geef een nieuwe tabelkolom een prioriteit (`data-p`). Uitzondering: het vergrote venster Rendement per dag/week op een telefoon.
- **Tabbladen van Analyse** (`.rep-tabs`): onder 400 px in twee rijen.
- **Vaste kopbalk:** `#topbar` is overal sticky op `top:0` (Core), met de veilige ruimte in de padding; 61 px hoog. Kolomkoppen van tabellen staan op `top:calc(61px + var(--safe-top))` (iPad rechtop: plus 57 px voor de tabbladenrij). Een nieuw sticky element moet rekening houden met die balk.
- **Ruimte bovenin:** nergens extra ruimte (`--top-extra` = 0, D44); de zijbalk op de laptop loopt door tot de bovenrand.
- **Breakpoints:**
  - telefoon: < 700 px;
  - tablet: 700–999 px; **hoog** (≥ 700 px, iPad rechtop) krijgt de laptopinhoud zonder zijbalk: kopbalk met appnaam en knoppen, daaronder de tabbladen in een rij (D66); **laag** (< 700 px, bijv. liggende iPhone) de telefoonopbouw met tabbalk;
  - in de CSS: "laptop" = `(min-width:1000px), (min-width:700px) and (min-height:700px)`; "telefoon en tablet" = `(max-width:699px), (max-width:999px) and (max-height:699px)`;
  - kleine laptop: 1000–1399 px, de grafiek over de volle breedte en de kaarten eronder;
  - laptop: ≥ 1400 px, met zijbalk en twee kolommen.
- **Versienummers:** `MAJOR.MINOR.PATCH`. MAJOR als de gebruiker iets moet doen, MINOR bij een nieuwe functie, PATCH bij een verbetering of fix.
- **Changelog-stijl:**
  - Kop `## X.Y.Z – datum`, één zin samenvatting.
  - Secties `### Toegevoegd / Gewijzigd / Verbeterd / Opgelost / Technisch / Let op`, met vetgedrukte labels.
  - Bij een wens schrijf je "(wens Wn)".
- **Roadmap:** een afgerond of gebouwd punt verdwijnt uit `ROADMAP.md` met `tools/wish.py Wn`. Een nieuw punt krijgt het volgende vrije nummer, dat bovenaan `ROADMAP.md` staat (nummers niet hergebruiken).

## 5. Stijl en vormgeving

- **Uitstraling:** rustig en donker, zoals de Delta-app. Thema's (D26): Donker (standaard), Zwart, Nachtblauw, Licht, Zacht, Hoog contrast en "Automatisch" (volgt het systeem, met per stand een keuze in `settings.themeD`/`themeL`).
- **Thema-code:** `THEMES` (sleutel, naam, achtergrond, accent, licht?) en `curTheme()`/`applyTheme()` bovenin `app.js`. Een thema = klasse `th-<naam>` op `<html>` met eigen waarden voor alle variabelen hieronder; lichte thema's krijgen ook `.light`. Nieuw thema: voeg het toe aan `THEMES`, geef het een `:root.th-<naam>` met **alle** variabelen in `index.html`, en voeg het toe aan `EXTRA` in `tests/specs/a11y.spec.mjs`.
- **Kleuren:** CSS-variabelen op `:root`, met het lichte thema in `:root.light`. Gebruik altijd de variabelen, nooit losse kleuren.

  | Variabele | Donker | Licht | Gebruik |
  |---|---|---|---|
  | `--bg` | #0b0d12 | #f3f4f7 | achtergrond |
  | `--card` / `--card2` | #151922 / #1c212c | #ffffff / #eceef2 | kaarten / actieve knop, hover |
  | `--line` | #262c39 | #e2e5ea | lijnen, randen |
  | `--text` / `--muted` | #eef1f6 / #8b93a5 | #151821 / #5b6372 | tekst / bijtekst |
  | `--green` / `--red` | #1fd17a / #ff5a5f | #047857 / #c8333a | winst / verlies (`.up`, `.down`) |
  | `--accent` | #4f8cff | #2563eb | links, focus, knoppen |
  | `--yellow` | #f5b942 | #8a5a0f | waarschuwing (`.warn-mark`) |

  De tabel toont Donker en Licht; de andere thema's staan als `:root.th-…` in `index.html`. In elk thema haalt alle tekst minstens 4,5:1 contrast.
- **Kleuren in grafieken:** `PAL = #4f8cff, #1fd17a, #f5b942, #b56cff, #ff7a59, #34c6d3, #8b93a5` voor de munten op volgorde van waarde, overal hetzelfde (verdelingsbalk, lijnen, stippen). Cash is grijs en gestippeld.
- **Lettertype:** systeemlettertype (`-apple-system, Segoe UI, Roboto…`), 15 px. Cijfers gebruiken `tabular-nums`, zodat bedragen onder elkaar uitlijnen.
- **Bouwstenen:**
  - `.card` (blok met afgeronde hoeken) en `.panel` (grafiekblok);
  - `.kv` (label links, waarde rechts);
  - `.seg` (schakelaar met knoppen, met `aria-pressed`) en `.link` (tekstknop);
  - `.btn` / `.btn.sec` / `.btn.danger`, `.rt` (compacte tabel) en `.hint` (uitleg in klein grijs).
- **Bedragen:** altijd via `money()` / `signed()` / `pct()`. Bedragen die met het oogje verborgen moeten kunnen worden, krijgen de klasse `.m`.
- **Iconen:** inline SVG (`ICONS`), met `aria-hidden` en een `aria-label` op de knop.
- **Teksttoon:** kort, Nederlands, je-vorm, geen vakjargon. Uitleg staat in een `.hint` onder het onderdeel.

## Financiële rendementsmodule (fase 4)
`js/financial-performance.js` is een pure rekenmodule voor externe kasstromen, XIRR, gekoppelde TWR, drawdown, vaste rente/inflatie, kosten- en verkoopstatistiek. `performanceBasis` deelt kasbasiscontrole tussen rapport en benchmarks; `performanceReport` gebruikt FIFO-states en historische waarderingsmodule. `rateBenchmarkCard` en `initRateBenchmark` bewaren apparaatinstellingen via bestaande opslag; de kaart blijft behouden bij render van Vergelijken, behalve in privacy. Geen nieuw gedeeld payloadveld. `paintAssets` en `assetLegend` gebruiken dezelfde volle muntlijnen, referenties behouden afzonderlijke stijl. Node-referenties in `tests/performance.test.mjs`, browserintegratie in `tests/specs/performance.spec.mjs`.

## Risicomodule (fase 5)
`js/financial-risk.js` bevat pure functies voor geobserveerde dagrendementen, correlatie/bèta, volledig gewogen portefeuillerendementen zonder gaten op te vullen, laatste aaneengesloten index, rendement/risico, concentratie en stress. `tests/risk.test.mjs` bevat referentiegevallen. UI-adapters riskOf, btcBeta, riskExtraCard, stressCard en fillReb gebruiken deze module; allocateContribution verdeelt op centen. portfolioComparisonRows gebruikt performanceBasis en XIRR per portefeuille via withPf. Browserreferenties in tests/specs/risk-planning.spec.mjs. Geen nieuw gedeeld payloadveld.

### Fase 7 – grafiekcache en transacties
- `indexChartCache()` bouwt uitsluitend binnen één synchrone portfoliografiekberekening een index per munt; geen permanente financiële cache.
- `fetchChart()` deelt lopende aanvragen en promoveert achtergrondwerk bij een voorgrondvraag. `drawChart()` toont verlopen bruikbare muntcache met melding en bewaakt element, periode en token bij verversing. Lege antwoorden overschrijven geen bruikbare cache.
- `repeatTx()` opent een nieuw concept zonder ID, notitie, externe referentie of plankoppeling; geen opslag vóór bevestiging.

## Onderhoud v5.6.1 – synchronisatiestatus
`data.updated` omvat het gedeelde koersarchief; optioneel `adminUpdated` wordt bij overige gedeelde saves bijgewerkt en bij merge met max behouden, met transactie-mod als historische ondergrens. Lokale instellingen en actuele koerscache gebruiken een aparte save-optie zonder payloadwrite. De app-adapter combineert gedeelde snapshots met de actuele kluis via bestaande merge en verwijderledger; de runtime controleert tussentijdse saves en dirty-status vóór groen. Core-manifest en releasepin blijven ongewijzigd. De synchronisatiedetails tonen lokale stand, niet een garantie op gelijkheid met alle apparaten. KT-tests dekken synthetische situaties; fysieke acceptatie staat apart.

## Onderhoud W70 – archivering van oude versleutelde opslag

De archiveringsfunctionaliteit (D92) is applicatiespecifiek en gebruikt de bestaande PWA-Core v1.6.1 zonder wijzigingen aan de generieke Core-bestanden.

### Verantwoordelijkheden

| Bestand | Verantwoordelijkheid |
| --- | --- |
| `js/legacy-archive.js` | Inventarisatie, archiefformaat, integriteitscontrole, herstelverificatie, archivering, verwijdering en herstel. |
| `js/core/runtime.js` | Sessiebewaking, opslagcontrole, synchronisatiebewaking en tijdelijk verificatiebewijs. |
| `app.js` | Gebruikersinterface, bevestigingen en koppeling met bestaande cryptografische functies. |
| `sw.js` | Venstercontrole en offline beschikbaarheid van de archiveringsmodule. |

### Archivering en verwijdering

1. Inventariseer `cpt.lock`, `cpt.vault` en `cpt.vcharts`.
2. Controleer de herstelbaarheid met het oorspronkelijke wachtwoord.
3. Maak een uniek archiefbestand aan onder `Archive/Cryptotracker/` in de bestaande private synchronisatierepository.
4. Lees het archief terug en controleer de integriteit en herstelbaarheid.
5. Bewaar het verificatiebewijs uitsluitend tijdelijk in het geheugen.
6. Toon repository, branch, pad en Git-blob-SHA. Vraag afzonderlijke toestemming voor lokale verwijdering.
7. Controleer opnieuw het externe archief, de lokale gegevens, de sessie, de actieve Core-opslag, andere appvensters en bekende appupdates.
8. Verwijder uitsluitend `cpt.vault` en `cpt.vcharts`.

Het archiefformaat bevat een eigen formaatversie, oorspronkelijke opslagwaarden, lengtes en SHA-256-controlesommen. De bestaande versleuteling en sleutelafleiding blijven ongewijzigd. Controlesommen vervangen de cryptografische authenticatie niet.

### Herstel

Een versleuteld archiefbestand kan offline worden gecontroleerd en hersteld met het oorspronkelijke wachtwoord. Herstel vereist afwezigheid van Core-opslag. Een leeg app-profiel mag de geverifieerde sleutelmetadata uit het archief overnemen. Alleen de navigatievoorkeur mag vooraf bestaan. Bij hervatting moeten aanwezige sleutelmetadata en grafiekcache exact overeenkomen. De uploadgrens en de herstelgrens zijn beide 16 MiB UTF-8. Beschikbare browseropslag kan kleiner zijn.

De schrijfvolgorde is sleutelmetadata, grafiekcache, kluis. Elke stap controleert de geschreven waarden. Afwijkende bestaande gegevens worden niet overschreven. Bij een onderbroken herstel blijft een gecontroleerde nieuwe herstelpoging mogelijk.

### Bevestiging van de actieve opslag

De appbrug telt ook grafiek- en instellingenwrites vóór ze de adapter bereiken. Na de adapter- en Core-flush moeten de aangevraagde, opgeslagen en bij aanvang waargenomen revisie gelijk zijn. De brug valideert de Core-envelope, vergelijkt de opgeslagen bytes met de geserialiseerde geheugenstand en leest de versleutelde apparaatinstellingen via Core terug. De migratiebevestiging, synchronisatiebestemming en ingeschakelde synchronisatie moeten kloppen. De laatste synchrone controle vergelijkt ook de ongewijzigde apparaatbox en beide wachtrijen via de revisie en schrijfteller. Bij verandering stopt de verwijdering. Opslaan en synchroniseren houden hun normale werking.

### Isolatie en beperkingen

- Alle Core-opslagsleutels en `cpt.lock` blijven behouden.
- Het actieve synchronisatiebestand wordt niet door de archiveringsfunctie overschreven.
- Het gegevensschema, de financiële rekenmodules en de app-identiteit blijven ongewijzigd.
- Een opslagfout, verlopen sessie, onvolledige verificatie of bekend updateconflict blokkeert verwijdering.
- De venstercontrole is een momentopname en biedt geen absolute bescherming tegen een oud appvenster dat onmiddellijk daarna wordt geopend.
- De controle van de private repositorystatus is geen atomaire garantie tegen gelijktijdige wijzigingen van repositoryinstellingen.

De resterende veiligheidsbeoordeling en acceptatievoorwaarden worden bijgehouden onder W70 in `ROADMAP.md`.
