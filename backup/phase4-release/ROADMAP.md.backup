# Roadmap – Crypto Portfolio

> **Dit bestand (toekomst):** alles wat nog moet of kan gebeuren: open punten, praktijktests en wensen. Het is de enige takenlijst.
> **Niet hier:** wat al gebouwd is → [`CHANGELOG.md`](CHANGELOG.md); waarom → [`DECISIONS.md`](DECISIONS.md); de stand van nu → [`README.md`](README.md); hoe de app in elkaar zit → [`ARCHITECTUUR.md`](ARCHITECTUUR.md).

Bijgewerkt: 30 november 2026 · ontwikkelplan fase 4 vanaf v5.0.2

**Zo werkt deze lijst**
- Elk punt heeft een vast nummer (W1, W2, …). Dat nummer verandert nooit, ook niet als er punten bij komen of af gaan. Volgende vrije nummer: W69.
- Wordt een punt gebouwd of afgerond, dan verdwijnt het hier (`python3 tools/wish.py W3`). In de [changelog](CHANGELOG.md) staat dan bij die versie "(wens W3)", zodat je kunt terugvinden wat ervan is geworden.

---

## Gefaseerde ontwikkeling

De onderstaande tabel is de uitvoeringsvolgorde; W-nummers blijven stabiel. CT-nummers verwijzen naar bewijs in [TECHNICAL-AUDIT.md](docs/TECHNICAL-AUDIT.md), geen afzonderlijke takenlijst. Zie [ontwerpstandaard](docs/MOBILE-FIRST-DESIGN.md) en [acceptatieplan](docs/REVIEW-IMPLEMENTATION-PLAN.md).

| Fase | Werkpakketten | Status |
| --- | --- | --- |
| 0 – Uitgangssituatie | W56, W55, W49 | Statische audit vastgelegd; CI/release en fysieke acceptatie open |
| 1 – Betrouwbaarheid | W57–W61 | Technisch geaccepteerd met beperking; historische kasbasis naar W62; fysieke acceptatie open |
| 2 – Modulaire architectuur | W62, W51 | Technisch geaccepteerd met beperkingen; zie [W62-plan](docs/W62-MODULAR-CORE.md) |
| 3 – Mobile-first | W63, W37 | Geaccepteerd op 8c20606; fysieke praktijkacceptatie overgeslagen met expliciet akkoord; releasevalidatie geslaagd op cdd8ac7; gemerged op ab318cd |
| 4 – Rendement | W64, W39, W20, W21, W5, W40 | In uitvoering; bundels A–D geïmplementeerd, integratievalidatie open |
| 5 – Risico en plannen | W65, W46, W43, W23 | Gepland |
| 6 – Rapportage | W66, W10, W4, W22 | Gepland |
| 7 – Prestaties en gemak | W67, W6, W33, W50 | Gepland |
| 8 – Optioneel | W7, W8, W16, W18, W19, W25, W26, W28–W32, W35, W36, W38, W41, W42, W53 | Afzonderlijk prioriteren |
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

### W64 – Rendementsmethoden
W39 uitbreiden met TWR, kasstroomgecorrigeerde benchmarks en drawdown; onafhankelijke referentiegevallen.

### W65 – Risicomanagement
Concentratie, scenarioanalyse, correlatie en transparante herbalancering volgens eigen doelen; geen handelsadvies of automatische orders.

### W66 – Rapportage
Maand-/jaarafsluiting, aansluiting op brontransacties, export en zichtbare gegevenskwaliteit.

### W67 – Prestatieverbetering
Meetbare render- en cacheprestaties, koerswachtrij, API-limieten en offline-regressies met synthetische gegevens.

---

## Open punten en praktijktests

### W55 – Fysieke acceptatie PWA-Core v1.4.0/v1.5.0
Test op iPhone/iPad (Safari en geïnstalleerde PWA) en Windows: bestaande kluis/passkeys, QR of tekstcode op nieuw apparaat, weigering bij bestaande kluis, v2-fallback, synchronisatie, vergrendelen, offline en service-worker-update. Nog niet afgevinkt.

### W49 – Nog te bevestigen op een echte iPhone
- Vervaging bovenin bij de app op het beginscherm (iOS 26/27): sinds 3.20.3 14 px ruimte in de vaste bovenbalk (D39).
- Back-up via het deelmenu en de lege app-wisselaar met vergrendeling aan (3.19.1). iOS maakt het plaatje voor de app-wisselaar soms al vóór de app het scherm kan verbergen.

### W50 – Koersen sneller zonder sleutel
Zonder CoinGecko-sleutel duurt de eerste keer laden met veel munten 10–15 s. Advies: een gratis Demo-sleutel. Is het daarna nog te traag, dan kan een GitHub-taak elk uur koersen ophalen (D45, nog niet gekozen).

### W51 – Wisselende test in de gaten houden
`inzicht.spec.mjs` › meebewegen met bitcoin faalde één keer bij de volle testrun op het telefoonprofiel (los steeds groen).

### W52 – Versleutelwachtwoord wijzigen
Kan in de app nog niet; dat zou een nieuwe functie zijn (bestand opnieuw versleutelen en alle apparaten opnieuw koppelen). Een bestaand wachtwoord korter dan 12 tekens blijft werken.

### W53 – Native iPhone-app in SwiftUI
Genoemd door Geert in een andere sessie; geen code in deze repository. Hij heeft geen Mac.

---

**Wensen**, per onderwerp. De fase-indeling hierboven bepaalt de uitvoeringsvolgorde; de bestaande wensnummers en omschrijvingen blijven behouden.

## Inzicht in je portfolio

### W5 – Kostenoverzicht
De betaalde kosten per broker en per jaar, en als percentage van je aankopen. Je ziet bijvoorbeeld of kleine aankopen je relatief veel kosten.

### W10 – Maandafsluiting
De eerste keer dat je de app in een nieuwe maand opent, zie je een korte samenvatting van de vorige maand: resultaat, inleg, beste en slechtste munt, betaalde kosten en hoe je ervoor staat ten opzichte van je doelen.

### W20 – Vergelijken met sparen en inflatie
Je rendement naast wat een spaarrekening (rente zelf in te stellen) en de inflatie in dezelfde periode hadden opgeleverd. Zo zie je of crypto het risico waard was.

### W21 – Daling vanaf de top
Hoeveel procent je portfolio (en elke munt) onder het hoogste punt ooit staat, en sinds wanneer. Bijvoorbeeld "18% onder de top van 12 maart".

### W22 – Houdtijd
Hoe lang je je munten gemiddeld al hebt, per munt en voor alles samen, en welk deel je langer dan een jaar hebt.

### W23 – Portefeuilles naast elkaar
Een overzicht van al je portefeuilles onder elkaar, met inleg, waarde, resultaat en rendement, zodat je ze makkelijk vergelijkt.

### W39 – Jaarrendement in procenten
Eén getal voor je gemiddelde rendement per jaar, bijvoorbeeld "+23% per jaar". Het telt mee wanneer je geld erin stopte: € 1.000 van vorige week weegt minder zwaar dan € 1.000 van twee jaar geleden. Zo kun je eerlijk vergelijken met sparen, aandelen of een ander jaar. Past bij W20.

### W40 – Hoe gingen je verkopen?
Bij hoeveel van je verkopen je winst maakte ("7 van de 10"), de gemiddelde winst tegenover het gemiddelde verlies, en je beste en slechtste verkoop. De app kent het resultaat per verkoop al (FIFO).

### W41 – Verkoopspijt: wat als je niet had verkocht?
Per verkoop wat die munten nu waard zouden zijn, naast wat je ervoor kreeg. Bijvoorbeeld "0,5 ETH verkocht voor € 900, nu € 1.300 waard". Je ziet dan of je vaak te vroeg verkoopt of dat winst nemen je juist geld opleverde.

### W42 – Koop je de dip?
Per aankoop je koopprijs vergeleken met de gemiddelde koers in die week of maand, bijvoorbeeld "je kocht gemiddeld 4% onder het weekgemiddelde". Anders dan het blok Vaste inleg kijkt dit naar elke aankoop afzonderlijk.

### W43 – Rendement tegenover risico per munt
Per munt hoeveel rendement je kreeg per "eenheid schommeling". Een munt met +30% en een rustige koers scoort dan beter dan een munt met +30% die alle kanten op schiet. Gebruikt dezelfde gegevens als het blok Risico, dus geen extra koersaanvragen.

## Kopen en verkopen voorbereiden

### W8 – Winst- en verliesgrens per positie
Een alert op basis van je eigen positie in plaats van een vaste koers, bijvoorbeeld "waarschuw bij +50% op mijn ETH" of "bij −20% ten opzichte van mijn gemiddelde aankoopprijs". Zo kun je winst nemen of verlies beperken volgens een plan dat je vooraf hebt gemaakt.

### W16 – Alert op je hele portfolio
Naast prijsalerts per munt een melding voor je totale waarde, bijvoorbeeld "waarschuw als mijn portfolio meer dan 5% in 24 uur daalt" of "als de totale waarde boven € 5.000 komt". Net als de prijsalerts wordt dit gecontroleerd zodra je de app opent.

### W28 – Bewegingsalert per munt
Een seintje als een munt meer dan een gekozen percentage in 24 uur stijgt of daalt (bijvoorbeeld 10%), zonder dat je een vaste koers hoeft te kiezen. Wordt gecontroleerd zodra je de app opent.

### W29 – Koopladder
Plan vooraf hoe je instapt, bijvoorbeeld "€ 200 bij −5%, € 300 bij −10%, € 500 bij −20%". De app laat zien welke stap bereikt is, waarschuwt bij het openen en vinkt een stap af als je de aankoop invoert.

### W30 – Verkoopladder
Hetzelfde voor winst nemen, bijvoorbeeld "verkoop 10% bij elke verdubbeling" of "een kwart bij +50%". Sluit aan bij W8.

### W31 – Slimme vaste inleg
Een variant op vaste inleg: meer inleggen als de koers laag staat en minder als hij hoog staat (bijvoorbeeld ten opzichte van het gemiddelde van de afgelopen 200 dagen). De app rekent ook terug wat dat in het verleden had opgeleverd.

### W46 – Waar zet ik mijn geld in?
Vul een bedrag in (bijvoorbeeld € 100) en de app rekent uit hoe je dat verdeelt om dichter bij je eigen doelverdeling te komen, bijvoorbeeld "€ 70 BTC, € 30 ETH", met hoe je verdeling er daarna uitziet. Het volgt alleen jouw eigen plan en voorspelt niets: de app zegt nooit welke munt gaat stijgen. Eventueel ook een seintje als een munt flink onder je gemiddelde aankoopprijs staat, en een koppeling met de vaste inleg. Past in Analyse › Plannen, bij de doelverdeling.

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

### W6 – Fijnere grafiek voor jonge munten
Bij munten die pas kort bestaan (zoals Axis Robotics) heeft de grafiek bij "1J" of "Max" maar een paar punten. CoinGecko geeft bij periodes van meer dan 90 dagen namelijk maar één koers per dag.

**Oplossing:** is de geschiedenis veel korter dan de gekozen periode, dan haalt de app de koersen opnieuw op voor precies die korte periode. Dat levert koersen per uur op. Rechtsonder in de grafiek staat dan "Koersen bekend vanaf …".

## Markt

### W25 – Totale cryptomarkt en aandeel van bitcoin
De totale waarde van de cryptomarkt en het aandeel van bitcoin daarin, met de verandering in 24 uur. Komt van CoinGecko, dus er is geen extra dienst nodig.

### W26 – Volglijst met resultaat sinds toevoegen
Bij elke munt op de volglijst hoeveel hij gestegen of gedaald is sinds je hem ging volgen, bijvoorbeeld "+12% sinds 3 okt".

## Gemak

### W33 – Transactie herhalen
Eén tik op een bestaande transactie geeft een nieuw formulier met dezelfde munt, broker en hetzelfde bedrag, met de datum van nu.

### W36 – Notities per munt
Op de munt-pagina een eigen notitie: waarom je de munt hebt, handige links en je plan. Synchroniseert met je andere gegevens.

### W38 – Deelbare afbeelding
Een plaatje van je verdeling en je rendement in procenten, zonder bedragen, om te delen of te bewaren.

---

## Bewust niet op de lijst

- **Melding bij een prijsalert terwijl de app dicht is:** daarvoor is een eigen server nodig, en die heeft GitHub Pages niet.
- **Automatisch transacties ophalen bij exchanges:** daarvoor zou de app geheime API-sleutels moeten beheren en afhankelijk zijn van exchange-API's. Dat past niet bij de statische, client-side architectuur.
