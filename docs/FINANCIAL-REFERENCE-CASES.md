# Onafhankelijke financiële referentiegevallen — fase 1

Status: testontwerp, nog niet uitgevoerd. Alle gegevens fictief. EUR tenzij expliciet anders. Geen productiekluis nodig. Gebruik vaste klok, geen live API en expliciete tijdzones. Verwachte uitkomsten zijn onafhankelijk van app.js opgesteld. Vergelijk geldbedragen op centen, hoeveelheid met passende tolerantie; controleer ook ontbrekende waarden en status.

| ID | Input | Onafhankelijke verwachting |
| --- | --- | --- |
| F01 | Koop A 10 × 100, B 5 × 200; A koers 120, B ontbreekt | Bekende waarde 1200, kostprijs 2000, dekking 1/2; totaalwaarde en totaalresultaat onbekend, geen -40% als definitief resultaat |
| F02 | F01, B koers 240 | Waarde 2400, kostprijs 2000, ongerealiseerd +400 (+20%) |
| F03 | Koop 2 × 100 met 4 kosten; koop 1 × 130 met 2 kosten; verkoop 2,5 × 150 met 5 kosten; actuele koers 160 | FIFO 2 × 102 + 0,5 × 132 = 270; netto opbrengst 370; gerealiseerd 100; resterend 0,5, kostprijs 66, waarde 80, ongerealiseerd 14 |
| F04 | A koopt 1 BTC voor 40000; B koopt 1 BTC voor 60000; B verkoopt 1 voor 70000; koers 80000 | Bij onafhankelijk FIFO: A kostprijs 40000, waarde 80000, ongerealiseerd 40000; B gerealiseerd 10000; gezamenlijk idem. D6: Alles samen is weergave |
| F05 | Storting 1000; koop 2 × 100; verkoop 3 × 150 zonder verdere aankopen | Aangegeven cash 1250; slechts 2 stuks gematcht, 1 ontbreekt. Geen definitief gerealiseerd of totaalrendement; transactie behouden voor herstel |
| F06 | Koop 2 × 100; transfer 1 van X naar Y, feeQty 0,1; koers 150 | X 1, Y 0,9, totaal 1,9; resterende kostprijs 190; fee-kostprijs 10; waarde 285; ongerealiseerd 95; gerealiseerd -10 volgens bestaande methode |
| F07 | Storting 1000; koop 2 × 100 plus 4 kosten; verkoop 1 × 150 minus 2 kosten; opname 100 plus 1 kosten; koers 160 | Cash 843; netto gestort 900; crypto 160; totaal 1003; resultaat +103; FIFO gerealiseerd 46 en ongerealiseerd 58; opnamefee 1 |
| F08 | Koop 1 op dag 1 voor 100; chart voor die munt ontbreekt; huidige koers 200 op dag 10 | Dag 1 mag niet ongemerkt tegen 200 gewaardeerd worden; gemarkeerde schatting 100 indien aankoopprijs gebruikt, of onbekend |
| F09 | BTC historie ontbreekt bij oude aankoop, actuele BTC-koers 80000 | Historische BTC-conversie onbekend of expliciet geschat; geen ongemerkte factor 1 |
| F10 | Oude aankoop 1000 EUR, BTC toen 40000; huidige waarde 3000 EUR, BTC nu 80000 | 0,025 BTC kostprijs; 0,0375 BTC waarde; BTC-resultaat +0,0125 BTC (+50%), EUR-resultaat +200% |
| F11 | Vorige koers 100, timestamp oud; succesvolle API-response bevat munt niet | Laatst bekende koers mag zichtbaar blijven met ouderdom/status; geen verse koers suggereren |
| F12 | Koop met datum na vaste peildatum, bestaande positie 1 | Toekomstige aankoop verandert actuele positie niet; blijft zichtbaar als aandachtspunt |
| F13 | Koop 2026-01-01T10:00:00+02:00 voor 100; koop 2026-01-01T09:00:00Z voor 200; verkoop daarna 1 voor 300 | Eerste koop is 08:00 UTC; FIFO gerealiseerd 200 en resterende kostprijs 200 |
| F14 | Backup met qty 0/-1/string/null, negatieve fee, ontbrekende price/amount of ongeldig hist; afzonderlijke gevallen | Weiger vóór mutatie; oorspronkelijke dataset ongewijzigd; geldige historische backups blijven importeerbaar |
| F15 | Zelfde koersdag/timestamp, twee verschillende prijzen | Merge A,B en B,A identiek; herhaalde merge idempotent; deterministische keuze documenteren |
| F16 | Historische peildatum met dezelfde bekende koers/hoeveelheid in overzicht, grafiek en rapport | Gelijke waardering en status, geen verschillende fallback |
| F17 | Verkoop met fee groter dan opbrengst; transfer met feeQty groter dan qty; wallet tijdelijk negatief | Detecteer ongeldige of uitzonderlijke administratie; domeinregel expliciet; geen stille correctie |
| F18 | Offline, oude geldige cache; HTTP 404/500 op appasset; andere PWA-cache op dezelfde origin | Laatst geldige app blijft bruikbaar; foutresponse niet als geldig asset bewaren; andere app-cache behouden |
| F19 | Onafhankelijke instellingenwijzigingen op twee apparaten met verschillende timestamps | Test en documenteer bestaande conflictsemantiek; geen stil verlies als veldmerge beloofd |
| F20 | Volledige dataset zonder fouten, daarna een ontbrekende koers en ongeldige verkoop | Bestaande Controle toont passende status en herstelactie; geen tweede controlesysteem |

F04, F12, F17 en F19: domein-/conflictsemantiek vastleggen vóór definitieve gedragscorrectie. F08/F09/F11: grens voor ouderdom en methode voor schattingen nog vast te leggen; tests moeten status controleren naast bedrag. F05: kasboeking is de ingevoerde transactie, niet stil aanpassen. F06: bestaande kostprijsbenadering, geen belastingadvies.

## Uitvoering
Eerst reproduceerbare karakterisering van de huidige code op de broncommit, vervolgens gerichte regressies op ontwikkelbranch. Node waar mogelijk, Playwright voor integratie en presentatie. Teststatus nooit afleiden uit deze tabel. Volledige regressie en fysieke acceptatie blijven afzonderlijk. 

## Aanvullende referentiegevallen W58/W59/W61

| Geval | Verwacht |
| --- | --- |
| F20 Overboeking 2 bij portefeuillebezit 1, met/zonder fee; andere portefeuille heeft 5 | Rendement onbekend, geen compensatie uit andere portefeuille |
| F21 A stort 1000, koopt 2 × 100 + 4; B koopt 1 × 200 + 2, verkoopt 0,5 × 300 − 1; koers 160 | Cash 796, netto-inleg 1053, waarde 1196, resultaat 143; maandinleg 1053 bij één maand |
| F22 Eerste kasboeking na eerdere trade | Toekomstige kasboeking verandert actuele classificatie niet; na eerste kasboeking waarschuwing voor ontbrekende openingskas. Historische methodiek blijft huidig en behoeft beoordeling |
| F23 Dubbele transactie- of collectie-ID in import | Weigeren vóór merge |

Broncommit 80f2368b1003b3a1a94b556d33949bd7dcac27ce; Tests 46401732371: 34/34 Node, 183 browsertests geslaagd, 43 overgeslagen; PWA-Core validation 46401732394 geslaagd. Browserprofielen zijn Chromium, geen fysieke Safari/Windows Hello-acceptatie.
