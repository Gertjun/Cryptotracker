# Fase 7 – Prestaties en gebruiksgemak

Basis: main e410414, v5.3.0, Core v1.5.0. Concept-PR #96.

- W33: herhaal als nieuw concept; bedrag, munt, broker, portefeuille en datum; actuele koers indien betrouwbaar, anders handmatig invullen. Geen automatische opslag.
- W6: korte recente geschiedenis bij 1J/Max verfijnen, veilige terugval, geen verzonnen punten. Bij minder dan twee punten of onvoldoende dekking geen verfijning.
- W67: tijdelijke cache-index. Referentie 500 punten, vier perioden per munt: 10 munten 200000→20040, 25 1250000→50100, 50 5000000→100200 theoretische cache-inspecties. Geen gemeten tijdwinst totdat browserresultaten beschikbaar zijn.
- W50: promotie bestaande achtergrondaanvraag, individuele opgeslagen grafiek direct zichtbaar, offline en lege respons behouden cache. Koude start en portfoliografiek blijven afhankelijk van netwerk/cache; geen externe dienst.

Acceptatie: volledige Tests en Core op actuele bronhead; timingbijlagen beoordelen; releasekandidaat apart opnieuw valideren. Fysieke iPhone/iPad/Windows nog open. Geen merge/publicatie zonder toestemming.

## Bronvalidatie
Bronvalidatie op 009f0256e100bf152c3896b9e63c5bcce2d42774: Tests 46631465775 (84/84 Node, 306 browser geslaagd, 44 overgeslagen, 0 gefaald); Core 46631465757 geslaagd. Alle 14 nieuwe browseruitvoeringen groen. Fysieke acceptatie en releasevalidatie open. Tijdmetingen in testrapport 15478208446 nog niet uitgelezen.
Correctie legacy-cleanup: bestaande versleutelde herstelbestanden en gemigreerde cache blijven gecontroleerd; lege nieuwe respons mag geen cache-item opleveren.
Releasekandidaat v5.4.0; volledige CI opnieuw vereist.

## Definitieve acceptatie
v5.4.0 geaccepteerd op 5595c05bfaa2fa1b0bbdf606054c3bf174187b90; Tests 46632425905 (84/84 Node, 306 browser geslaagd, 44 overgeslagen, 0 gefaald), Core 46632425935 groen. Expliciet akkoord op beperkingen en overslaan fysieke praktijkacceptatie. PR #96 gemerged op 713d3f536baa60603b9b5170e1f4e5ef01a75a12 (identieke Git-tree); main Tests 46643789063, Core 46643789138, Pages 46643785568 geslaagd. Live browserversie niet onafhankelijk geverifieerd.

W67, 500 tijdpunten en vier cacheperioden per munt, 10/25/50 munten: telefoonprofiel 26→8, 144→13, 595→35 ms; laptopprofiel 35→7, 157→13, 608→32 ms. Alle waarderingen exact gelijk; eenmalige synthetische CI-metingen, geen fysieke apparaattest of totale laadtijd.
W50 gedeeltelijk; koude start niet bewezen versneld.
