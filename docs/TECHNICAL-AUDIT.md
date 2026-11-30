# Technische audit — fase 0

Datum: 29 november 2026. Bron: main b4266226f68777a96eeb3c4dd4384ecdc5a96813 (app 4.4.0, Core 1.4.0).
Methode: gerichte statische inspectie van app.js, sw.js, Core-app-adapter/runtime, configuratie, besluiten en testdocumentatie plus calc/sync-tests. Geen productiegegevens, geen uitgevoerde regressies op deze broncommit. Prioriteit betreft risico, niet bewezen incidenten.

| ID | Prioriteit | Bewijs in code | Vereiste regressie / acceptatie |
| --- | --- | --- | --- |
| CT-01 | Hoog | portfolio(): ontbrekende prijs slaat waarde over, maar kostprijs niet; unreal/ret blijven numeriek | Twee posities, één ontbrekende prijs: bekende subtotaal zichtbaar, definitief totaalrendement onbekend |
| CT-02 | Hoog | portfolioSeries(): ontbrekende chart gebruikt huidige koers, vóór eerste datapunt de eerste koers, zonder prijs uiteindelijk 0 | API-uitval voor één munt, gaten en ontbrekende startdata: geen stilzwijgende actuele koers of nul als historische observatie |
| CT-03 | Hoog | btcAt()/K(): prijsEst of actuele BTC-koers als fallback, neutrale factor zonder positieve koers | Historische BTC-data ontbreken: schatting expliciet of resultaat onbekend; bekende koersen exact reproduceerbaar |
| CT-04 | Hoog | computeCoin()/coinStates() beperken verkoop tot beschikbare lots; cashEffect() boekt gehele verkoop | Verkoop groter dan bezit: markeer administratie inconsistent en voorkom definitief resultaat uit tegenstrijdige grootheden; geen automatische gegevenswijziging |
| CT-05 | Hoog | computeCoin()/coinStates() gebruiken TX() per munt, ook in __all; FIFO-lots niet per portefeuille gescheiden | A koopt 1 BTC voor 40000, B koopt 1 voor 60000, B verkoopt voor 70000: gecombineerde gerealiseerde winst 10000 indien FIFO per portefeuille; besluit expliciteren voor implementatie |
| CT-06 | Hoog | isValidBackupTransaction() controleert id/type/datum, niet typegebonden numerieke velden; importFile() merge vóór verdere validatie | Ongeldige qty/price/fee/amount/feeQty en ongeldige nevenstructuren weigeren vóór mutatie; geldige oude back-ups behouden |
| CT-07 | Hoog | refreshPrices() behoudt niet-teruggegeven prijzen; portfolio() beoordeelt price maar niet ts | Simuleer ontbrekende API-response en oude cache: ouderdom en dekking zichtbaar, geen stilzwijgend actueel resultaat |
| CT-08 | Middel | merge(): hist kiest eerste bij gelijk tijdstip en verschillende prijs | merge(a,b) en merge(b,a) leveren dezelfde historische waarde bij gelijke tijdstempels |
| CT-09 | Middel | computeCoin()/portfolio() verwerken alle TX(); dataIssues() waarschuwt pas voor toekomst | Toekomstige aankoop/verkoop/storting uitgesloten van actuele balans; expliciete afspraak voor geplande transacties |
| CT-10 | Hoog | snapshot() schat of gebruikt kostprijs; portfolioSeries() andere fallback; portfolio() slaat waarde over | Eén gemeenschappelijke waarderingsregel met status, bron en tijdstip; grafiek en rapport sluiten aan bij gelijke peildatum |

## Aanvullende onderzoekspunten
- CT-11: datumvolgorde: localeCompare op datumtekst in computeCoin/coinStates, maar backup accepteert tijdzones; chronologische volgorde testen met offsets en gelijke timestamps.
- CT-12: service worker cachet alle same-origin GET-responses (ook niet-ok), verwijdert alle caches behalve eigen cache bij activate en valt terug op index.html bij ontbrekende assets. Test scoped cache-opruiming, HTTP-fouten en offline herstel; geen wijziging zonder regressie.
- CT-13: exportData() schrijft leesbare JSON; expliciete privacywaarschuwing en veilig alternatief onderzoeken, niet stilzwijgend exportformaat veranderen.
- CT-14: mergeConfig() kiest hele cfg bij verschillende mod; onafhankelijke wijzigingen op twee apparaten testen. Geen claim van verlies zonder test.
- CT-15: Core v3 QR geeft volledige toegang; reeds geaccepteerd D69. W55 fysieke acceptatie blijft nodig. Geen app-specifieke cryptografie.
- CT-16: checkCard()/dataIssues() bestaan al: negatieve cash, walletstanden, oversold, afronding, toekomst, duplicaten, ontbrekende koersen en sync/back-up. Uitbreiden, niet dupliceren. Controleer Core-status en historie.
- CT-17: app.js 3219 regels, dubbele FIFO-logica in computeCoin/coinStates; extractie pas na karakterisering. Meet render- en cacheprestaties met synthetische dataset.
- CT-18: saveTx() staat een verkoop met kosten groter dan bruto-opbrengst toe; domeinregel en compatibiliteit verifiëren.
- CT-19: acctSummary() controleert eindsaldi, niet noodzakelijk historische negatieve walletstanden; test overboekingen en terugdatering.

## Positieve controles
- Bestaande calc-tests omvatten FIFO bij dezelfde dag, handels-/netwerkkosten, historische cache-invalidering, grafiek/tabel en BTC.
- App-adapter heeft seriële write queue, bewaart fouten tot succesvolle volledige save; runtime wacht op adapter.flush vóór sync. Core-modulegrens en bestaande compatibiliteit behouden.
- D69 documenteert QR-risico; Core releasepin, appconfig en SW-cache komen overeen.
- Workflow: main, PR, handmatig; geen workflow gestart in deze audit.

## Open fase-0-verificatie
Main-head gecontroleerd, geen open PR gevonden. PR-gefilterde workflowlookup en gecombineerde statussen beide leeg: niet gelijk aan bewezen groene CI; push-runs/deployment/release-tag niet onafhankelijk bevestigd. README noemt 4.3.0 main terwijl bron 4.4.0 is. W55 fysieke acceptatie open volgens roadmap. Geen volledige security-audit van upstream Core of live browser/praktijktest. Geen productiecode gewijzigd. Fase 0 statische audit gereed voor beoordeling; formele acceptatie en CI-bewijs nog open.

## Fase 1 – technische eindbeoordeling (30 november 2026)

Broncommit 80f2368b1003b3a1a94b556d33949bd7dcac27ce; Tests 46401732371: 34/34 Node, 183 browsertests geslaagd, 43 overgeslagen; PWA-Core validation 46401732394 geslaagd. Browserprofielen zijn Chromium, geen fysieke Safari/Windows Hello-acceptatie.

| Audit | Werkpakket | Implementatie / regressiebewijs | Beoordeling |
| --- | --- | --- | --- |
| CT-01, CT-02, CT-03, CT-07, CT-10 | W57 | F01/F02/F08–F11/F16, quoteQuality, chartValuation, BTC-waarschuwing | Technisch gedekt; fysieke acceptatie open |
| CT-04, CT-05, CT-09, CT-11, CT-18, CT-19 | W58 | F03–F07/F12/F13/F17, portefeuille-FIFO, historische wallettekorten, overschrijding transferbezit, gemengde kasstromen | Technisch gedekt voor geteste gevallen; historische kasbasis hieronder |
| CT-06, CT-13 | W59/EA-06 | F14, backupValidationError, dubbele ID's vóór merge, exportwaarschuwingen, payload-guard.spec.mjs | Technisch gedekt; bestaande echte administratie nog fysiek testen |
| CT-08, CT-12, CT-14 | W60 | F15/F18/F19, sync.spec.mjs, legacy-adapter.spec.mjs, update.spec.mjs | Technisch gedekt; echte offline-/update-/multidevice-test open |
| CT-16 | W61 | dataIssues/checkCard, cashOpeningIssues, Core getSyncInfo | Implementatie en regressies aanwezig; UI-waarschuwingen nog fysiek verifiëren |
| CT-15 | W56/W55 | Core 1.5.0 pin; synthetische Core-integratie, QR/passkey-regressie | Fase-0 release/deployment en fysieke acceptatie niet bewezen |
| CT-17 | W62 | Dubbele FIFO-logica gekarakteriseerd door referentietests | Uitvoering fase 2; niet afsluiten in fase 1 |

**Resterende beperking:** historische grafieken en rapportages houden de op de huidige administratie gebaseerde kasmethodiek aan. Bij transacties vóór de eerste kasboeking signaleert Controle mogelijk ontbrekende openingskas. Dit is geen bewijs dat iedere historische kasstroomaansluiting correct is; wijziging van de boekhoudkundige basis vereist een expliciet besluit en referentiegevallen. W58/W61 blijven voor dit punt open tot beoordeling. Geen automatische reparatie van brontransacties.

**Acceptatie:** kandidaat voor technische beoordeling; geen formele acceptatie, merge, app-release of fysieke test in deze stap.
