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

Bijgewerkt 1 januari 2027. **Gepubliceerd: v5.8.1** met PWA-Core v1.6.1 (PR #115, D91).

**Onderhoudskandidaat W70 – nog niet gepubliceerd:** veilige archivering van oude versleutelde opslag om lokale opslagruimte vrij te maken (D92).

De nieuwe functionaliteit maakt het mogelijk de oude versleutelde kluis en grafiekcache gecontroleerd te archiveren in de bestaande private synchronisatierepository. Lokale verwijdering vereist afzonderlijke bevestiging en hernieuwde verificatie van het archief.

- **Herstel** werkt ook zonder het oorspronkelijke apparaat. Download het gecontroleerde bestand en bewaar pad, branch en Git-blob-SHA uit Opslagbeheer apart. Houd de repository privé en laat het archief intact. Bewaar het oorspronkelijke wachtwoord veilig.
- **Voor verwijdering** controleer je de appversie. Sluit andere vensters en oude installaties. Open ze pas na het onderhoud en ververs ze eerst. Een oud venster kan na de laatste controle nog schrijven.
- **Bij onderbreking** bewaar je de actieve kluis, de resterende opslag en het archief. Wis niets handmatig. Gebruik voor herstel een apart leeg browserprofiel met de actuele app. Kies ‘Oud versleuteld archief herstellen’, selecteer het bestand, controleer en herstel het met het oude wachtwoord. Herlaad daarna. Zie [praktijkplan](docs/W70.md).
- **Technische stand** op ontwikkelcommit 03794a8 zijn 202 unittests geslaagd. Core v1.6.1, financiële modules, opslagprefix en gegevensschema zijn ongewijzigd. De [herbeoordeling](https://github.com/Gertjun/Cryptotracker/pull/117#issuecomment-8277077370) bevestigt de gerichte correcties. De [R5-proef](docs/W70.md#r5--vrijgave-na-sluiten) toont een tijdelijk bezet slot na sluiten. De oorzaak van de historische fout vraagt onafhankelijke beoordeling. De acht gerichte browsergevallen slagen lokaal. Volledige release-CI en apparaatproeven staan open. Releaseacceptatie blijft geblokkeerd.

De eerdere bewijzen staan in [PWA-FASE-8.md](docs/PWA-FASE-8.md) en de [CHANGELOG](CHANGELOG.md). De resterende werkzaamheden staan uitsluitend in de [ROADMAP](ROADMAP.md). De functionele ontwikkeling blijft afgesloten (D88).

**Goed om te weten**
- GitHub Pages cachet 10 minuten. De service worker vangt dat op sinds 3.3.2; een apparaat met een heel oude versie heeft het één keer.
- De bescherming met de gegevensversie (D32) werkt alleen op apparaten met 3.19.0 of nieuwer. Werk alle apparaten bij voordat `DATA_V` ooit omhoog gaat.
- De app draait bewust niet op het PWA-template, wel op PWA-Core (D36).
- Controleer bij een screenshot met een "bug" eerst het versienummer in Instellingen: een oude versie uit de cache was eerder de oorzaak.
- Werk alle apparaten bij naar v5.8.1 of nieuwer voordat je het wachtwoord wijzigt. Opnieuw koppelen is voor deze Core-update niet nodig.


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

### Technische eindvalidatie (ontwikkelkandidaat)

D1 prestatiebeoordeling geaccepteerd. [Tests #1217](https://github.com/Gertjun/Cryptotracker/actions/runs/47158050015) / [Core #1065](https://github.com/Gertjun/Cryptotracker/actions/runs/47158050175) op 071fe450cd159f0cfee0543608f24236ae259ecc volledig groen; 44 profielskips zijn alle in het andere profiel geslaagd. Aanvullende echte HTTPS-upgradeproef met bestaande versleutelde synthetische administratie geslaagd op [#1218](https://github.com/Gertjun/Cryptotracker/actions/runs/47184355438), 6c006a95f4eac6137342384e70a6ca39e7b95e93; Core #1066 groen. Alle vier encrypted benchmarkscenario's reviewRequired=[]; legacy 40 laptop startup 293,50→342,03 ms, binnen aard en absolute omvang D1-beperking; 600 laptop 472,21→374,72 ms. Geen nieuwe materiële runtimewijziging. Fysieke controle na publicatie; geen releaseclaim.
