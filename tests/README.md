# Tests – Crypto Portfolio

Automatische tests die controleren of de app nog goed werkt na een wijziging. Ze draaien vanzelf op GitHub bij elke upload (tabblad **Actions**), en je kunt ze ook op je eigen computer draaien.

## Wat wordt getest

| Bestand | Wat |
|---|---|
| `specs/phase8b-market.spec.mjs` | W25 marktgegevens/validatie/cache/throttle; W26 vaste EUR-referentie, legacy, privacy, re-follow, merge. |
| `specs/core-deletion-revival.spec.mjs` | Vaste-ID-records mogen na een verwijdering alleen herleven met een aantoonbaar nieuwere wijziging; gelijke, oudere en ontbrekende tijdstempels blijven verwijderd. |
| `specs/core-password-race.spec.mjs` | Een wachtwoordwijziging tijdens een lopende opslag bewaart de nieuwste transactie; na heropenen werkt alleen het nieuwe wachtwoord. |
| `specs/core-full-storage.spec.mjs` | Een apparaat met volle opslag overschrijft na heropenen geen nieuwere transacties op GitHub en haalt ze op zodra er weer ruimte is. |
| `specs/core-version-status.spec.mjs` | De zichtbare PWA-Core-versie en commit komen overeen met de releasepin; synchronisatiestatus toont uitgeschakeld, nog niet gesynchroniseerd, geslaagd of mislukt. |
| `specs/smoke.spec.mjs` | Alle schermen openen zonder JavaScript-fouten of blokkades door de beveiligingsregels (CSP), ook een lege app. |
| `specs/a11y.spec.mjs` | Toegankelijkheid (WCAG 2.2 AA) met axe-core, in het donkere en lichte thema, en de portfoliografiek met het toetsenbord. |
| `specs/calc.spec.mjs` | Berekeningen: cash, inleg en gerealiseerde winst uit de test-export; grafiek en tabel tonen hetzelfde percentage; bitcoinweergave; afronding in formulieren; de verkoopsimulator. |
| `specs/sync-mutation-status.spec.mjs` | KT01–KT07: mutatietijdstippen, lokale instellingen zonder gedeelde write, behoud kascorrectie bij verouderde snapshots, twee versleutelde Core-kluizen via nep-GitHub, herstart en opslagfouten. Fysieke acceptatie blijft apart. |
| `specs/sync.spec.mjs` | Versleutelde GitHub-synchronisatie tussen twee apparaten, inclusief portefeuilles, verwijderen, koppelcode en controle dat wijzigingen in bestaande koersarchiefdagen worden herkend (met een nep-GitHub). |
| `specs/columns.spec.mjs` | Kolommen van de tabel Bezittingen verplaatsen, verbergen, bewaren en standaard herstellen; de keuze komt mee bij het samenvoegen van twee apparaten; de Volglijst heeft dezelfde kolommen; op een brede laptop is er geen schuifbalk; de kolommen 1 uur, 4 uur en 1 jaar. |
| `specs/fit.spec.mjs` | Tabellen en grafieken passen op het scherm (geen schuifbalk opzij) op telefoon, 768, 1024, 1280 en 1440 px; te brede tabellen verbergen eerst de minst belangrijke kolommen, met een melding. |
| `specs/indeling.spec.mjs` | De navigatie en opmaak van de kopbalk komen uit PWA-Core (`css/base.css` en `js/core/nav.js`, D67): tabbalk onderin op de telefoon, tabbladen op de iPad, inklapbare zijbalk op de laptop; Instellingen als vierde tabblad; oude adressen van Rapporten openen Analyse; filters en totalen achter de knop Filter op de telefoon; transacties van een munt vóór de rekenhulpen; kolomkoppen die blijven staan bij scrollen; ingevulde velden in Instellingen blijven staan. |
| `specs/zijbalk.spec.mjs` | Op de laptop met gewone schuifbalken (zoals op Windows) staan appnaam, inklapknop en versienummer op elk scherm op dezelfde plek. |
| `specs/coingecko.spec.mjs` | Verzoeken aan CoinGecko blijven binnen de limiet (6 direct, daarna 15 per minuut; met sleutel 10 en 30). |
| `specs/beveiliging.spec.mjs` | Nieuwe wachtwoorden minimaal 12 tekens (met indicator en oogje), kort wachtwoord bij een bestaand bestand, synchroniseren na 20 s en bij verlaten, twee tabbladen, gegevensversies, back-up, app-wisselaar en toegestane PBKDF2-instellingen. |
| `specs/markt.spec.mjs` | Marktsentiment (angst- en hebzuchtmeter) op het Overzicht met gisteren en vorige week, uitzetten in Instellingen, en geen blok of fouten als alternative.me niet antwoordt (met een nep-alternative.me). |
| `specs/inzicht.spec.mjs` | Afstand tot break-even op de munt-pagina en als kolom, bijdrage per munt per maand/kwartaal/jaar, meebewegen met bitcoin, munten vergelijken in één grafiek, en het Overzicht zelf indelen (blokken verbergen en verplaatsen). |
| `specs/passkey.spec.mjs` | Na opnieuw installeren een bestaande passkey uit het wachtwoordbeheer opnieuw gebruiken, dezelfde passkey niet dubbel toevoegen, en ontgrendelen (met een virtuele passkey van Chromium). |
| `specs/update.spec.mjs` | Een nieuwe versie komt direct binnen, ook als de server de browser laat cachen (zoals GitHub Pages). |
| `npm run test:syntax` | Snelle syntaxiscontrole van `app.js` en `sw.js`, zonder browser of extra afhankelijkheden. |
| `specs/mobile-layout.spec.mjs` | Mobile-first indeling, muntgrafiek, privacy en toetsenbordbediening. |
| `npm run test:html` | De HTML voldoet aan de standaard (html-validate). |

Alles draait op twee schermformaten: **telefoon** (iPhone 13) en **laptop** (1440 × 900).

De tests gebruiken **nep-koersen** (`mock.mjs`), een **vaste datum** (26 oktober 2026) en synthetische transacties uit `fixtures/test-transactions.json`. Er gaat dus niets naar CoinGecko of GitHub, en de uitkomsten zijn elke keer gelijk. De fixture bevat 84 transacties. De uitkomsten liggen vast: cash € 439,87, netto gestort € 1.600, gerealiseerd € 47,79.

## Zelf draaien

Je hebt [Node.js](https://nodejs.org) 22 of nieuwer nodig.

```bash
cd tests
npm ci
npx playwright install chromium
npm run test:all
```

Bij een fout maakt Playwright een rapport met schermafbeeldingen: `npx playwright show-report`.

## Op GitHub

- Bij elke upload start **Actions › Tests** vanzelf. Bij de commit verschijnt een groen vinkje of een rood kruisje.
- Na Node-installatie voert de workflow eerst `npm run test:syntax` uit, nog vóór npm ci en Playwright-installatie. Bij een syntaxisfout stopt de workflow direct. `npm run test:all` begint lokaal eveneens met deze controle.
- Bij mislukte browsertests staat onder de run bij **Artifacts** het `testrapport` als dit kon worden aangemaakt.
- Een run met de hand starten kan via **Actions › Tests › Run workflow**.

De tests hebben geen invloed op de app zelf; GitHub Pages blijft gewoon de bestanden in de hoofdmap publiceren.

## Absolute winst/verlies (v5.7.0)
WV01–WV03 in `specs/calc.spec.mjs`: synthetische kasstromen, gerealiseerd resultaat, onbekende waarden, nuldoorgang, kleuren, privacy, beide grafiekformaten en selecteerbaarheid zonder schermoverloop. Uitvoering en fysieke acceptatie nog open.

## Fase 7
`specs/phase7-usability.spec.mjs`: herhalen als nieuw concept, korte historie, terugval. `specs/phase7-performance.spec.mjs`: gelijkheid waarderingen bij 10/25/50 munten, 500 tijdpunten en vier perioden per munt, timingbijlage, prioriteit, verlopen cache, offline en lege respons. Tijdmetingen zijn indicatief; geen vaste snelheidsdrempel. Fysieke platformmetingen blijven apart.

## Releaseprocedure D85
Gerichte tests tijdens ontwikkeling. Definitieve versie, cache en documentatie bundelen vóór ready for review; één volledige pre-release regressie en Core-validatie op actuele releasehead, tenzij risicowijziging of fout extra validatie vereist. Main-controles behouden.

## PWA Improvement Program fase 8
WP8.4/5: `specs/program-privacy.spec.mjs` controleert alle vijf grafiekmodi in privacy, overzicht/zoom, ARIA, markers en assen, plus presentatievaluta en ontbrekende absolute resultaten. WP8.7: byte-identieke financiële modules en validator in `valuation.test.mjs`; herijking uitsluitend na inhoudelijke beoordeling. Geen nieuwe runtime-dependency.

WP8.8: afzonderlijke `playwright.program-performance.config.mjs` met `benchmarks/program-performance.spec.mjs`, vereist vaste baseline onder `.perf-baseline/`; alleen fase-8 workflowbranch. Vijf afwisselende runs per variant/profiel, synthetische data, volledige financiële outputdigest, medians/spreiding, DOM en aanvragen. Niet gelijk aan versleutelde/native PWA-start.
