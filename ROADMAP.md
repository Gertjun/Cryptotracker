# Roadmap – Crypto Portfolio

> **Dit bestand (toekomst):** alles wat nog moet of kan gebeuren: open punten, praktijktests en wensen. Het is de enige takenlijst.
> **Niet hier:** wat al gebouwd is → [`CHANGELOG.md`](CHANGELOG.md); waarom → [`DECISIONS.md`](DECISIONS.md); de stand van nu → [`README.md`](README.md); hoe de app in elkaar zit → [`ARCHITECTUUR.md`](ARCHITECTUUR.md).

Bijgewerkt: 1 januari 2027 · gepubliceerd 5.8.1 · onderhoudskandidaat W70 in ontwikkeling · eerdere functionele roadmap afgesloten

**Zo werkt deze lijst**
- Elk punt heeft een vast nummer (W1, W2, …). Dat nummer verandert nooit, ook niet als er punten bij komen of af gaan. Volgende vrije nummer: W71.
- Wordt een punt gebouwd of afgerond, dan verdwijnt het hier (`python3 tools/wish.py W3`). In de [changelog](CHANGELOG.md) staat dan bij die versie "(wens W3)", zodat je kunt terugvinden wat ervan is geworden.

---

## Gefaseerde ontwikkeling

De onderstaande tabel beschrijft de eerdere uitvoeringsvolgorde; er is geen actieve vervolgplanning. W-nummers blijven stabiel. CT-nummers verwijzen naar bewijs in [TECHNICAL-AUDIT.md](docs/TECHNICAL-AUDIT.md), geen afzonderlijke takenlijst. Zie [ontwerpstandaard](docs/MOBILE-FIRST-DESIGN.md) en [acceptatieplan](docs/REVIEW-IMPLEMENTATION-PLAN.md).

| Fase | Werkpakketten | Status |
| --- | --- | --- |
| 0 – Uitgangssituatie | W56, W55, W49 | Statische audit vastgelegd; CI/release en fysieke acceptatie open |
| 1 – Betrouwbaarheid | W57–W61 | Technisch geaccepteerd met beperking; historische kasbasis naar W62; fysieke acceptatie open |
| 2 – Modulaire architectuur | W62, W51 | Technisch geaccepteerd met beperkingen; zie [W62-plan](docs/W62-MODULAR-CORE.md) |
| 3 – Mobile-first | W63, W37 | Geaccepteerd op 8c20606; fysieke praktijkacceptatie overgeslagen met expliciet akkoord; releasevalidatie geslaagd op cdd8ac7; gemerged op ab318cd |
| 4 – Rendement | W64, W39, W20, W21, W5, W40 | Geaccepteerd op e642141; fysieke acceptatie overgeslagen met expliciet akkoord; gemerged op ea5f170; Pages niet geverifieerd |
| 5 – Risico en plannen | W65, W46, W43, W23 | Geaccepteerd op 60ee21d; fysieke acceptatie overgeslagen met expliciet akkoord; gemerged op dacc43c |
| 6 – Rapportage | W66, W10, W4, W22 | Geaccepteerd op 2d9ceaf; fysieke acceptatie expliciet overgeslagen; main e410414 en Pages-deployment groen; W4 gedeeltelijk |
| 7 – Prestaties en gemak | W67, W6, W33, W50 | Geaccepteerd op 5595c05; main 713d3f5 en Pages groen; fysieke acceptatie expliciet overgeslagen; W50 gedeeltelijk |
| 8 – Optioneel | W7, W18, W19, W25, W26, W29–W32, W35, W36, W38, W41, W42, W53 | Afgesloten – resterende wensen uitgesteld (D88). 8A gepubliceerd; W69 functioneel geaccepteerd; 8B W25/W26 geaccepteerd en gemerged in v5.6.0; Pages nog niet onafhankelijk geverifieerd. |
| Parallel – Beveiliging | W52 | Afstemmen met PWA-Core; geen eigen cryptografie |

### W68 – Resultaatkleur portfoliografiek
Praktijkbevinding v5.0.0: waarde boven/onder inlegreferentie opnieuw herkenbaar in € Totaal en zoom, behoud gestippelde referentie, legenda en privacy. 5.0.1 technisch groen op 58dd9b9 en gemerged op 167ce3f. Vervolg 5.0.2: technisch groen op 8ac9b1b, Tests 46513979005 en Core 46513979039; gemerged op 755451e. Fysieke visuele controle niet onafhankelijk vastgesteld.

### W56 – Technische uitgangssituatie
CT-15: actuele CI/release/deployment verifiëren; W55 en W49 fysiek accepteren. Geen groene status aannemen op basis van lege checkresultaten.

### W57 – Waardering en koerskwaliteit
CT-01, CT-02, CT-03, CT-07, CT-10: bekende, geschatte, verouderde en ontbrekende koersen onderscheiden; consistent tussen overzicht, grafieken en rapporten, inclusief BTC.

**EA-06 – Core-opslaggrens:** EA-06: PWA-Core v1.5.0 vastgepind op 25706c975e82766f9e91d6627a750aca8a125cde; opt-in payloadvalidator en versleutelde herstelkopie in Cryptotracker. Technische CI op 2a6afbeb05f91730756175e2994cf64ae412d776 geslaagd (46366055396, 46366055455). Fysieke gecombineerde acceptatie op iPhone/iPad/Windows blijft open; geen merge of publicatie.

### W58 – FIFO en aansluitcontrole
CT-04, CT-05, CT-09, CT-11, CT-18, CT-19: onafhankelijke portefeuilles, chronologische volgorde, peildatum, ongeldige verkoop/transfer en aansluiting kasstromen. Geen automatische correctie van opgeslagen transacties.

### W59 – Back-upvalidatie
CT-06, CT-13: typegebonden velden en structuren valideren vóór import; privacy van leesbare export expliciet maken, compatibiliteit behouden.

### W60 – Synchronisatie en offline
CT-08, CT-12, CT-14: deterministische koersmerge, gelijktijdige instellingen en veilig service-worker-herstel. Core-wijzigingen upstream.

### W61 – Gegevenscontrole
CT-16: bestaande Controle uitbreiden met waarderingskwaliteit en aansluitcontroles; geen tweede controlesysteem.

### W62 – Modulaire financiële rekenkern
CT-17: gefaseerde extractie met karakterisering en Node-tests; behoud bestaande resultaten waar correct, geen framework.

---

## Open punten en praktijktests

**Fase 4:** gebouwde wensen zijn beschreven in CHANGELOG 5.1.0; releaseacceptatie afgerond (zie fasetabel). Beperkingen: volledige historische koersdekking, openingskas, muntnetwerkkosten in euro en fysieke acceptatie zijn niet bewezen.

### W55 – Fysieke acceptatie PWA-Core v1.4.0/v1.5.0
Test op iPhone/iPad (Safari en geïnstalleerde PWA) en Windows: bestaande kluis/passkeys, QR of tekstcode op nieuw apparaat, weigering bij bestaande kluis, v2-fallback, synchronisatie, vergrendelen, offline en service-worker-update. Historische W55 niet afgevinkt; kandidaat v5.8.0 heeft echte Chromium-HTTPS-upgrade #1218 groen, fysieke praktijkcontrole uitgesteld tot na publicatie. W49 eveneens fysiek open.

### W49 – Nog te bevestigen op een echte iPhone
- Vervaging bovenin bij de app op het beginscherm (iOS 26/27): sinds 3.20.3 14 px ruimte in de vaste bovenbalk (D39).
- Back-up via het deelmenu en de lege app-wisselaar met vergrendeling aan (3.19.1). iOS maakt het plaatje voor de app-wisselaar soms al vóór de app het scherm kan verbergen.

### W50 – Koersen sneller zonder sleutel
Gedeeltelijk gerealiseerd in v5.4.0: directe individuele cacheweergave en promotie gedeelde aanvraag. Koude start zonder cache en portfoliografiek blijven netwerkafhankelijk; eerder 10–15 s gemeld, geen actuele fysieke meting. Advies: gratis Demo-sleutel. Externe GitHub-koerstaak niet gekozen.

### W51 – Wisselende test in de gaten houden
`inzicht.spec.mjs` › meebewegen met bitcoin faalde één keer bij de volle testrun op het telefoonprofiel (los steeds groen).

### W52 – Versleutelwachtwoord wijzigen
Kan in de app nog niet; dat zou een nieuwe functie zijn (bestand opnieuw versleutelen en alle apparaten opnieuw koppelen). Een bestaand wachtwoord korter dan 12 tekens blijft werken.

### W53 – Native iPhone-app in SwiftUI
Genoemd door Geert in een andere sessie; geen code in deze repository. Hij heeft geen Mac.

---

**Wensen**, per onderwerp. Alle resterende wensen blijven behouden zonder planning of uitvoeringsverplichting. W25/W26 hieronder zijn reeds gerealiseerd in v5.6.0 en blijven ter referentie staan op verzoek; overige bestaande wensnummers en omschrijvingen blijven ongewijzigd.

## Inzicht in je portfolio

### W41 – Verkoopspijt: wat als je niet had verkocht?
Per verkoop wat die munten nu waard zouden zijn, naast wat je ervoor kreeg. Bijvoorbeeld "0,5 ETH verkocht voor € 900, nu € 1.300 waard". Je ziet dan of je vaak te vroeg verkoopt of dat winst nemen je juist geld opleverde.

### W42 – Koop je de dip?
Per aankoop je koopprijs vergeleken met de gemiddelde koers in die week of maand, bijvoorbeeld "je kocht gemiddeld 4% onder het weekgemiddelde". Anders dan het blok Vaste inleg kijkt dit naar elke aankoop afzonderlijk.

## Kopen en verkopen voorbereiden

### W29 – Koopladder
Plan vooraf hoe je instapt, bijvoorbeeld "€ 200 bij −5%, € 300 bij −10%, € 500 bij −20%". De app laat zien welke stap bereikt is, waarschuwt bij het openen en vinkt een stap af als je de aankoop invoert.

### W30 – Verkoopladder
Hetzelfde voor winst nemen, bijvoorbeeld "verkoop 10% bij elke verdubbeling" of "een kwart bij +50%". Sluit aan bij W8.

### W31 – Slimme vaste inleg
Een variant op vaste inleg: meer inleggen als de koers laag staat en minder als hij hoog staat (bijvoorbeeld ten opzichte van het gemiddelde van de afgelopen 200 dagen). De app rekent ook terug wat dat in het verleden had opgeleverd.

## Administratie

### W4 – Staking-overzicht
Je ontvangen beloningen per munt en per jaar, in aantal en in euro's op het moment van ontvangst, met een geschat jaarrendement in procenten.

### W7 – Labels per transactie
Geef transacties een label, zoals "lange termijn", "trade" of "pensioen". Je kunt dan filteren op label en per label je rendement en inleg zien.

### W18 – Beleggingsdagboek
Leg bij een aankoop of verkoop vast waaróm je het deed ("dip gekocht na nieuws", "winst genomen"). Na 3, 6 en 12 maanden laat de app zien hoe die beslissing uitpakte, zodat je kunt terugkijken welke redenen goed werkten.

### W19 – Box 3-schatting
Op basis van je waarde op 1 januari (uit het jaaroverzicht) een schatting van de box 3-belasting. Het tarief, het vrije bedrag en een eventuele fiscale partner stel je zelf in, omdat de regels vaak veranderen. Duidelijk gemarkeerd als schatting.

### W32 – Aankopen in dollar of stablecoin
Een aankoop of verkoop in dollar, USDT of USDC invoeren. De app rekent die om naar euro tegen de koers van die dag.

### W35 – Transactieherinnering
Een melding op het overzicht als je laatste transactie lang geleden is, bijvoorbeeld "Je hebt 3 weken geen transactie ingevoerd". Het aantal weken stel je zelf in.

## Grafieken

## Markt

### W25 – Totale cryptomarkt en aandeel van bitcoin
De totale waarde van de cryptomarkt en het aandeel van bitcoin daarin, met de verandering in 24 uur. Komt van CoinGecko, dus er is geen extra dienst nodig.

### W26 – Volglijst met resultaat sinds toevoegen
Bij elke munt op de volglijst hoeveel hij gestegen of gedaald is sinds je hem ging volgen, bijvoorbeeld "+12% sinds 3 okt".

## Gemak

### W36 – Notities per munt
Op de munt-pagina een eigen notitie: waarom je de munt hebt, handige links en je plan. Synchroniseert met je andere gegevens.

### W38 – Deelbare afbeelding
Een plaatje van je verdeling en je rendement in procenten, zonder bedragen, om te delen of te bewaren.

---

## Bewust niet op de lijst

- **Melding bij een prijsalert terwijl de app dicht is:** daarvoor is een eigen server nodig, en die heeft GitHub Pages niet.
- **Automatisch transacties ophalen bij exchanges:** daarvoor zou de app geheime API-sleutels moeten beheren en afhankelijk zijn van exchange-API's. Dat past niet bij de statische, client-side architectuur.

## Afzonderlijk geautoriseerd onderhoud

### W70 – Veilige archivering van oude versleutelde opslag

**Aanleiding:** synchronisatie kan worden geblokkeerd door de gedeelde localStorage-limiet.

**Besluit:** D92, issue #116, Governance-reservering A-CPT-ARCHIVE.

**Status** — D93 getest. Beoordeel R5 onafhankelijk en houd [R7](https://github.com/Gertjun/Cryptotracker/pull/118) apart tot afstemming van de testafhankelijkheden. [Bewijs en open poorten](docs/W70.md). Releaseacceptatie geblokkeerd.

- [x] Versleutelde archivering in een afzonderlijk archiefpad.
- [x] Controle van herstelbaarheid en externe archiefintegriteit.
- [x] Afzonderlijk bevestigde lokale verwijdering.
- [x] Offline herstel vanuit een archiefbestand.
- [x] Bescherming van de actieve Core-kluis.
- [x] Venster- en updatecontroles.
- [x] Historisch bewijs op dffa7d3 (34/34 verwijderingsproeven).
- [ ] Onafhankelijke herbeoordeling van R1–R8, inclusief oude vensters, private bestemming en herstel op leeg profiel.
- [ ] Beoordeling van de incidentele synchronisatietestfout.
- [ ] Beoordeling van de syntaxprocedureafwijking en afhankelijkheidswaarschuwing.
- [ ] Definitieve releasekandidaat, volledige CI en onafhankelijke beoordeling.
- [ ] Formele acceptatie, afzonderlijke publicatietoestemming en fysieke praktijktests.

De bestaande Core-pin, financiële berekeningen, het gegevensschema en het actieve synchronisatiepad blijven ongewijzigd. Dit onderhoud heropent de afgesloten functionele roadmap niet.
