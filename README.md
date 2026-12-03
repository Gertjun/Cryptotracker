# Crypto Portfolio

Een persoonlijke app om je crypto-investeringen bij te houden: wat je hebt gekocht en verkocht, wat het nu waard is en hoeveel winst of verlies je per munt en per aankoop hebt. De opzet lijkt op de Delta-app van eToro.

**Openen:** <https://gertjun.github.io/Cryptotracker/>

De app werkt in de browser en is te installeren op het beginscherm van je iPhone, iPad of laptop. Er is geen account en geen eigen server nodig.

---

## Wat kun je ermee

- **Overzicht:** totale waarde, inleg, cash en (on)gerealiseerde winst, met een grafiek over 1 uur tot alles (Max), inclusief absolute historische winst/verlies.
- **Per munt:** koersgrafiek, je aankopen en verkopen, gemiddelde aankoopprijs, resultaat per aankoop, marktinformatie en prijsalerts.
- **Transacties:** aankopen, verkopen, stortingen, opnames, ontvangsten en overboekingen. Exporteren naar CSV.
- **Weergave in €, $ of ₿:** in bitcoin zie je of je beter had gedaan door alleen bitcoin te houden. De administratie blijft altijd in euro.
- **Meerdere portefeuilles**, los te bekijken of samen.
- **Analyse** in vijf tabbladen: Rendement, Vergelijken, Risico, Plannen en Administratie. Maand- en jaarafsluiting, CSV/PDF, stakingontvangsten en FIFO-houdtijd; sluitbare maandsamenvatting op Overzicht.
- **Hulpmiddelen:** doelen, vaste inleg, doelverdeling, wat-als, risico, gemiddelde-prijs-calculator en verkoopsimulator.
- **Licht en donker thema**, of automatisch volgens je apparaat.

Winst en kostprijs worden berekend volgens **FIFO**: bij een verkoop tellen de oudste aankopen eerst. Kosten tellen mee in de aankoopprijs.

## Installeren op je beginscherm

- **iPhone/iPad (Safari):** open de link, tik op het deelicoon en kies **Zet op beginscherm**.
- **Laptop (Chrome of Edge):** open de link en klik in de adresbalk op het installeericoon.

Een nieuwe versie komt vanzelf binnen. Naast de appnaam (laptop) of bovenin (telefoon) staat dan "update beschikbaar". Het versienummer staat in de hoofdbalk.

## Je gegevens

- Alles staat **op je eigen apparaat**, in de browser.
- **Synchroniseren tussen apparaten** kan via één bestand in een **privé-repository op GitHub**. Dat bestand is versleuteld met een wachtwoord dat alleen jij kent; GitHub ziet alleen onleesbare tekst. Een nieuw apparaat koppel je met een geheime QR-code of koppelcode, zonder pincode of wachtwoord in te voeren. Oude v2-koppelcodes met pincode en wachtwoord blijven leesbaar. De nieuwe code geeft volledige toegang: deel hem uitsluitend met je eigen apparaat; een gekopieerde sleutel of token blijft bruikbaar na de drie minuten geldigheid in de app.
- Elke synchronisatie wordt op GitHub bewaard, dus je kunt een **eerdere versie terugzetten**.
- De app praat alleen met deze website, met **CoinGecko** (koersen), met **alternative.me** (marktsentiment, uit te zetten in Instellingen) en met **GitHub** (synchronisatie). Andere verbindingen worden door de browser geblokkeerd.
- Optioneel kun je de app **vergrendelen** met Face ID / Touch ID (passkey) en een herstelwachtwoord.

> Ben je het wachtwoord kwijt, dan kan niemand de gesynchroniseerde gegevens nog openen. Bewaar het goed.

## Waar vind je wat

Elk onderwerp staat op één plek (D62).

| | Vraag | Bestand |
| --- | --- | --- |
| Heden | Waar staan we nu, wat doet de app? | dit bestand, `README.md` |
| Heden | Hoe zit de code in elkaar (opbouw, conventies, stijl)? | [`ARCHITECTUUR.md`](ARCHITECTUUR.md) |
| Toekomst | Wat moet of kan er nog gebeuren? | [`ROADMAP.md`](ROADMAP.md) |
| Verleden | Wat is er per versie veranderd? | [`CHANGELOG.md`](CHANGELOG.md) |
| Verleden | Waarom is iets zo gekozen? | [`DECISIONS.md`](DECISIONS.md) |

Werkafspraken voor Claude: [`CLAUDE.md`](CLAUDE.md). Testen: [`tests/README.md`](tests/README.md). Ontwerp en plan van de overstap naar PWA-Core (momentopnamen): map `docs/`.

## Stand

Gepubliceerde basis v5.7.0 (PR #104). Ontwikkelkandidaat v5.8.0 (PR #105): PWA Improvement Program fase 8, officiële Core 1.6.0, behoud eigen kluis-, synchronisatie- en financiële contracten. Volledige CI, prestatiebeoordeling en expliciete releaseacceptatie open.

Onderhoudskandidaat v5.6.1 (PR #103): synchronisatiedetails en bescherming tegen verouderde snapshots; nog niet gepubliceerd. Actieve functionele ontwikkeling blijft afgesloten. Werk alle apparaten bij na acceptatie; geen nieuwe koppeling voorzien. Automatische en fysieke acceptatie nog open.

**Ontwikkelstatus: afgesloten bij v5.6.0 (1 december 2026).** PR #100 is gemerged op `f4b6b78ff98464a4c9d619c80a73213eb2a9a9ec` na expliciete releaseacceptatie. Tests en PWA-Core-validatie op releasehead `f2357ffdfab7e82335f6097bf5b12d037258ffeb` zijn geslaagd; Pages-publicatie niet afzonderlijk geverifieerd. Fase 8A/8B gerealiseerd; resterende wensen en openstaande praktijktests blijven in [ROADMAP.md](ROADMAP.md). Geen actieve vervolgplanning (D88).

Bijgewerkt: 1 december 2026. v5.4.0 geaccepteerd op 5595c05bfaa2fa1b0bbdf606054c3bf174187b90; Tests 46632425905 (84/84 Node, 306 browser geslaagd, 44 overgeslagen, 0 gefaald), Core 46632425935 groen. Expliciet akkoord op beperkingen en overslaan fysieke praktijkacceptatie. PR #96 gemerged op 713d3f536baa60603b9b5170e1f4e5ef01a75a12 (identieke Git-tree); main Tests 46643789063, Core 46643789138, Pages 46643785568 geslaagd. Live browserversie niet onafhankelijk geverifieerd. Fasen 0–7 geaccepteerd met geregistreerde beperkingen; fase 8 optioneel. W4/W50 gedeeltelijk open.

- Fasen 0–3 doorlopen met geregistreerde beperkingen; W63 en W37 technisch geaccepteerd op `8c2060643ec105e225dbfd3f182abdf86c662b1f`: Tests 46505902546 (39 Node, 270 browser geslaagd, 44 overgeslagen), Core validation 46505902561 groen. Releaseversie vereist nieuwe CI op actuele head.
- Betrouwbaardere FIFO, koerskwaliteit, validatie van back-ups en Core-payload, modulaire rekenkern, vernieuwde mobile-first schermen en grafieken, instelbare dichtheid, uitleg op aanvraag. Core 1.5.0, bestaande kluis, opslagprefix, datapad, schema en passkeys behouden.
- Gebruiker zag expliciet af van fysieke praktijkacceptatie voor fasen 3 en 4 en accepteert de resterende risico's. Geen bewijs voor fysieke Safari/PWA, VoiceOver, Face ID/Windows Hello, echte data en alle fysieke schermcombinaties; W49/W55/EA-06 blijven als niet uitgevoerd geregistreerd. Historische openingskas, individuele grafiekkleuren en W51-monitoring blijven beperkingen.
- Praktijkbevinding na v5.0.0: waarde boven/onder bestaande inlegreferentie weer herkenbaar met groen/rood in € Totaal, ook in zoom; geen onderliggende neutrale duplicaatlijn of afzonderlijk legenda-item buiten privacy. Neutrale segmenten uitsluitend bij gelijkstand; volledige neutrale lijn in privacy. Fase 4: XIRR, benaderde TWR, drawdown, sparen/inflatie, kosten en verkoopanalyse op afzonderlijke branch; volle muntlijnen hersteld. Technische bronvalidatie op 9dfff26aaf5674e8f30b68962f2f203b01b949de: Tests 46521794342 (63/63 Node, 278 browser geslaagd, 44 overgeslagen, 0 gefaald), Core 46521794223 groen. Releaseacceptatie afgerond; fase 5 bundels A–E: risico, rendement/risico, nieuwe inleg en portefeuillevergelijking. Technische bronvalidatie op 3461e66e74fff4c9abda0a4ccae57effa7fd01ef: Tests 46597734090 (75/75 Node, 284 browser geslaagd, 44 overgeslagen, 0 gefaald), Core 46597734112 groen. Alle drie nieuwe browserreferenties en W44 op telefoon- en laptopprofiel geslaagd. Releasehead vereist opnieuw volledige CI; fysieke acceptatie en expliciet merge-/publicatieakkoord open.

**Goed om te weten**
- GitHub Pages cachet 10 minuten. De service worker vangt dat op sinds 3.3.2; een apparaat met een heel oude versie heeft het één keer.
- De bescherming met de gegevensversie (D32) werkt alleen op apparaten met 3.19.0 of nieuwer. Werk alle apparaten bij voordat `DATA_V` ooit omhoog gaat.
- De app draait bewust niet op het PWA-template, wel op PWA-Core (D36).
- Controleer bij een screenshot met een "bug" eerst het versienummer in Instellingen: een oude versie uit de cache was eerder de oorzaak.

## Koersen

De koersen komen van [CoinGecko](https://www.coingecko.com). Zonder sleutel duurt de eerste keer laden met veel munten 10 tot 15 seconden. Met een gratis **Demo-sleutel** van CoinGecko (in te vullen onder Instellingen) gaat het sneller.

## Wat staat er in deze repository

| Bestand of map | Inhoud |
|---|---|
| `index.html` | De pagina en alle opmaak. |
| `app.js` | Alle werking van de app. |
| `sw.js` | Zorgt dat de app offline werkt en updates direct binnenkomen. |
| `manifest.json`, `icon*` | Naam en iconen voor het beginscherm. |
| `CHANGELOG.md` | Alle versies en wat er veranderde. |
| `ROADMAP.md` | Wat er nog moet gebeuren: open punten, praktijktests en wensen. |
| `tests/` | Automatische tests (zie [tests/README.md](tests/README.md)). |
| `tools/` | Hulpscripts om een nieuwe versie uit te brengen. |
| `ARCHITECTUUR.md`, `DECISIONS.md`, `CLAUDE.md` | Opbouw van de code, besluiten en werkafspraken voor verdere ontwikkeling. |

De app is gewoon HTML, CSS en JavaScript, zonder framework of bouwstap. GitHub Pages publiceert de bestanden in de hoofdmap.

## Versies en tests

- Versienummers hebben de vorm `MAJOR.MINOR.PATCH`. **MAJOR** betekent een ingrijpende wijziging; eventuele benodigde gebruikersacties worden per release vermeld, **MINOR** een nieuwe functie, **PATCH** een verbetering of foutoplossing. Zie de [changelog](CHANGELOG.md).
- Op concept-PR's draaien lichte syntax- en Node-controles; bij faseacceptatie draaien de volledige tests op telefoon- en laptopformaat (tabblad **Actions**), inclusief berekeningen, synchronisatie, toegankelijkheid en updates. Zie D75.

## Let op

Dit is een persoonlijk hulpmiddel, geen financieel of belastingadvies. Controleer belangrijke bedragen altijd bij je broker of exchange.


**Patch 5.2.1:** praktijkbevinding thema Donker op laptop: alleen groen, rood en blauw van Donker krachtiger gemaakt, oppervlakken en vijf andere thema’s ongewijzigd. Donker gebruikt dezelfde kleuren op telefoon en laptop; geen aparte schermspecifieke instelling. CI en praktijkcontrole open.
