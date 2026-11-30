# Review en implementatieplan

29 november 2026. Goedgekeurde richting; geen productie-release. De bestaande ROADMAP.md blijft leidend voor wensnummers en open wensen totdat de fase-indeling daarin is verwerkt.

| Fase | Scope | Acceptatie |
| --- | --- | --- |
| 0 | Actuele head, release 4.4.0, Core 1.4.0, audit, CI en documentatie | Audit met bewijs, release-status en open risico's vastgelegd; fysieke acceptatie W55 afzonderlijk |
| 1 | Ontbrekende koersen, FIFO/oversold, BTC-historie, gegevenscontrole | Geen misleidende definitieve waarden; regressies met synthetische gegevens, bestaande administratie intact |
| 2 | Modulaire rekenkern, koersdatamodule, testoptimalisatie | Gelijkwaardige resultaten, snelle Node-tests, browserregressie; geen framework |
| 3 | Mobile-first UI/UX en grafieken | Zie MOBILE-FIRST-DESIGN.md; alle bestaande functies en thema's behouden |
| 4 | XIRR/TWR, W39, W20, W21, W5, W40 | Kasstroom- en benchmarkmethoden expliciet; onafhankelijke referentiegevallen |
| 5 | W46, W43, concentratie, correlatie, stresstests | Herleidbare scenario's, geen voorspellingen of automatisch handelen |
| 6 | W10, W4, W22, rapportage/export | Reconciliatie met brontransacties; gegevenskwaliteit zichtbaar |
| 7 | W6, W33, W50, prestaties en gebruiksgemak | Meetbare verbetering, offline en API-limieten behouden |
| 8 | Overige bestaande wensen, afzonderlijke prioritering | Alleen gekozen wensen implementeren; W52 beveiliging apart prioriteren |

## Bevestigde broncode-aandachtspunten
- portfolio(): waarde zonder ontbrekende koers, kostprijs inclusief die positie; missing vlag aanwezig maar afgeleide resultaten kunnen vertekenen.
- computeCoin(): oversold vlag aanwezig; doorwerking naar kasstromen, import, historische reeks en gecombineerde portefeuilles nog controleren.
- K(): neutrale factor bij ontbrekende historische BTC-koers; expliciete onvolledigheid onderzoeken.
- app.js circa 342 k tekens; gefaseerde extractie met regressies, geen herschrijving.
- Core QR bevat volledige toegang; Core-besluit respecteren, fysieke acceptatie en veiligheidswaarschuwingen controleren.
- README noemt main 4.3.0 terwijl app/config en service worker op gecontroleerde main 4.4.0 bevatten. Release-status nog niet vastgesteld.
- Actuele main b4266226f68777a96eeb3c4dd4384ecdc5a96813; geen open PR gevonden. PR-workflowzoekopdracht gaf geen runs; geen bewijs van volledige CI-status.
- Bestaande gegevenscontrole checkCard() in Analyse/Administratie eerst inventariseren; uitbreiden in plaats van dupliceren.

## Werkwijze
Geen productiegegevens benaderen. Back-ups van gewijzigde bestaande bestanden volgens projectafspraak. Eén PR per afgebakende fase waar passend; geen main-wijziging zonder akkoord. Bundel wijzigingen; lokale/Node-tests waar mogelijk, volledige regressie bij acceptatie, fysieke tests afzonderlijk. Geen automatische release. Behoud alle bestaande W-nummers en historische besluiten.
