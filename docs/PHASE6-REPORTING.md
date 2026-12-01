# Fase 6 – Rapportage (W66, W10, W4, W22)

Basis: v5.2.1, main 6c033328fb9be27736f16ff31804ace902177d59.
PR #94 technisch groen op fb6f5e474bc99bfe62121204948766f85252f7f0; gebruiker heeft vijf praktijkcontroles afgevinkt en toestemming voor merge/publicatie gegeven. Pages-deployment niet onafhankelijk gecontroleerd.

## Bundel A – rekencontract
- Gebruik TX(), bestaande FIFO per portefeuille, externalFlows en historische waardering; nooit de actuele prijs als historische koers.
- Kalenderperioden in lokale tijd, halfopen [begin, einde). Waarde direct vóór begin en einde; transacties exact op de grens tellen één keer mee. Lopende periode expliciet voorlopig.
- Resultaat = eindwaarde − beginwaarde − netto externe inleg. Cashbasis per portefeuille expliciet, onbekende openingskas of onvolledige FIFO/waardering maakt resultaat onbekend. Geschatte koersen zichtbaar als schatting.
- Kosten in EUR apart, zonder ze nogmaals van resultaat af te trekken. Netwerkkosten in munten niet stil als nul EUR voorstellen.
- Houdtijd: resterende FIFO-lots per munt, aantalgewogen leeftijd en aandeel minstens een kalenderjaar oud. Voor alle verschillende munten waardegewogen (geen optelling van aantallen van verschillende munten); ontbrekende/verouderde koers of onvolledige FIFO maakt totaal onbekend.
- Staking: ontvangsten hebben nu prijs nul en alleen vrije notitie; expliciete classificatie nodig. Geen automatische interpretatie van alle ontvangsten als staking. Historische koers op ontvangsttijd; onbekend blijft onbekend. Geschat rendement alleen bij voldoende betrouwbare blootstellingsbasis; nooit verwarren met contractuele APY.

## Bundel B – afsluitingen
Maand/jaar selecteerbaar, overzicht met begin/eindwaarde, inleg, resultaat, kosten, bijdrage per munt, gegevenskwaliteit; aansluiting op brontransacties; export met identieke filters en kwaliteitsvelden. Eerste opening nieuwe maand: vorige maand tonen, geen blokkade, geen notificatie in privacy; doelen op huidige stand alleen als zodanig benoemd.

## Bundel C – staking
Expliciete indeling, bestaande notities uitsluitend als aanwijzing, geen automatische mutatie van historie. Controleer payloadvalidatie, import/export, synchronisatie en oude clients vóór toevoeging van velden.

## Bundel D – houdtijd
FIFO-lots hergebruiken, overdracht tussen wallets verandert leeftijd niet behalve verbruikte netwerkfee. Gesloten posities en toekomstige transacties niet meetellen.

## Bundel E – acceptatie
Privacy inclusief exports en automatische maandkaart; telefoon/laptop, ontbrekende koersen, grensmomenten, gemengde portefeuilles, FIFO-tekorten, staking versus airdrop, nulbezit, transferfee, offline shell en Core-pin. Node-referentietests; volledige browserregressie en Core-validatie op actuele releasehead vóór acceptatie. Geen merge/publicatie zonder apart akkoord.

## Implementatiestand
- A: gedeelde module financial-reporting.js en negen Node-referentietests; acht losse rekencontroles geslaagd, permanente suite nog niet uitgevoerd.
- B: periodekaart, CSV, gedeelde PDF-resultaatberekening en sluitbare maandkaart toegevoegd; regressie open.
- C: expliciete classificatie via herkenbare notitieprefix om compatibiliteit met oudere clients en CSV te behouden. Geen automatische classificatie. Stakingrendement niet beschikbaar: gestakete blootstelling ontbreekt. W4 dus gedeeltelijk gerealiseerd.
- D: FIFO-houdtijdkaart toegevoegd (schrikkeldag: verjaardag op laatste dag van februari); per munt aantalgewogen, portefeuille waardegewogen. Regressie open.
- E: review, syntaxcontrole, Node-suite, browserreferenties, privacy en volledige CI nog open. Geen merge of publicatie.

## Bronvalidatie
Bronvalidatie ed02fec02745717f2c3908e761d8ec3c90321747: Tests 46624076533 en Core 46624076698 geslaagd. Releasehead opnieuw valideren; fysieke acceptatie open. Geen merge/publicatie zonder akkoord.

## Definitieve acceptatie
v5.3.0 geaccepteerd op 2d9ceaf62026199223342608b7f60e221b286eed (Tests 46625494534, Core 46625494650 groen); fysieke praktijkacceptatie overgeslagen met expliciet akkoord. PR #95 gemerged op e410414c21a0f325c2e8415642f88fd5afdfee31; main Tests 46626367808, Core 46626367711 en Pages-deployment 46626364986 geslaagd. Browserversie niet onafhankelijk gecontroleerd. W4 blijft gedeeltelijk open.
