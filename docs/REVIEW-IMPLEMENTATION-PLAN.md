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

## Technische tussenstand 30 november 2026

EA-06: PWA-Core v1.5.0 vastgepind op 25706c975e82766f9e91d6627a750aca8a125cde; opt-in payloadvalidator en versleutelde herstelkopie in Cryptotracker. Technische CI op 2a6afbeb05f91730756175e2994cf64ae412d776 geslaagd (46366055396, 46366055455). Fysieke gecombineerde acceptatie op iPhone/iPad/Windows blijft open; geen merge of publicatie.

W58 heeft reeds productie-implementatie en onafhankelijke referentiegevallen F03–F07, F12–F13 en F17 in tests/valuation.test.mjs. Eerst dekking en resterende afwijkingen beoordelen; geen tweede FIFO-implementatie toevoegen.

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

## Overgang fase 2 (30 november 2026)

Technische fase-1-acceptatie op b60e800eb3e07567e8b53caeb014b0c6432e4a51 na akkoord met voortzetting; historische kasbasis overgedragen aan W62, fysieke acceptatie open. PR #88 blijft open, geen merge of publicatie. Zie docs/W62-MODULAR-CORE.md.

## Overgang naar release 5.0.0
Fase 3 geaccepteerd op 8c2060643ec105e225dbfd3f182abdf86c662b1f (Tests 46505902546: 39 Node, 270 browser geslaagd, 44 overgeslagen; Core validation 46505902561 groen). Fysieke praktijkacceptatie overgeslagen met expliciete risicoacceptatie gebruiker, geen fysieke tests als geslaagd geregistreerd. W49/W55/EA-06 niet uitgevoerd, historische openingskas en W51-monitoring blijven open. D76: tussentijdse releasekandidaat 5.0.0 voor fasen 0–3; volledige release-CI op actuele head, afzonderlijk merge- en publicatieakkoord vereist. Fase 4 op nieuwe branch na publicatie.

## Fase 4 – bundel A
W64/W39/W21: pure financial-performance module, XIRR met conservatieve wortelselectie, gekoppelde kasstroomgecorrigeerde dagindex en drawdown; bestaande FIFO en cashbasis hergebruikt. Privacy, ontbrekende koersen, openingskas, negatieve kapitaalbasis en meerdere tekenwisselingen expliciet. Referentiegevallen Node toegevoegd, nog niet uitgevoerd. Resterend: adapter- en browsertests, W20 en benchmarks, W5/W40, integrale faseacceptatie. Geen workflow per kleine commit.

## Fase 4 – gebundelde integratievalidatie
Bundels A–D: W64/W39/W20/W21/W5/W40 eerste implementatie, plus volle muntlijnen op Overzicht. Onafhankelijke Node-referentiegevallen en browserintegratie met synthetische gegevens. Geen werkpakket afgesloten vóór actuele CI. Beperkingen: conservatieve XIRR bij meerdere tekenwisselingen, benaderde TWR, beschikbare archiefkoersen in plaats van all-time historie, vaste zelf gekozen inflatie/rente, netwerkkosten in munten niet gewaardeerd in euro. Fysieke acceptatie en release afzonderlijk.

## Fase 4 – technische eindbeoordeling en releasekandidaat
Technische bronvalidatie op 9dfff26aaf5674e8f30b68962f2f203b01b949de: Tests 46521794342 (63/63 Node, 278 browser geslaagd, 44 overgeslagen, 0 gefaald), Core 46521794223 groen. Releasehead vereist opnieuw volledige CI; fysieke acceptatie en expliciet merge-/publicatieakkoord open. Volle muntlijnen, W20 invoerbehoud, FIFO-adapter en legacy-sync expliciet geslaagd op actuele bronhead. Geen fysieke acceptatie geregistreerd; alle eerder gedocumenteerde financiële beperkingen blijven van kracht. Releasekandidaat 5.1.0 op PR #92, geen merge of publicatie zonder akkoord.

## Fase 5 – technische eindbeoordeling en releasekandidaat
Technische bronvalidatie op 3461e66e74fff4c9abda0a4ccae57effa7fd01ef: Tests 46597734090 (75/75 Node, 284 browser geslaagd, 44 overgeslagen, 0 gefaald), Core 46597734112 groen. Alle drie nieuwe browserreferenties en W44 op telefoon- en laptopprofiel geslaagd. Releasehead vereist opnieuw volledige CI; fysieke acceptatie en expliciet merge-/publicatieakkoord open. W65/W43/W46/W23 geïmplementeerd in bundels A–E; beperkingen D80/D81 (20 grootste posities voor correlatie, minimaal 30 gemeenschappelijke dagrendementen, 80% dekking en exacte eindpunten voor W43, kasbasiscontrole, kosten buiten simulatie). W49/W55/EA-06 fysieke tests blijven niet uitgevoerd. Releasekandidaat 5.2.0 op PR #93; geen merge of publicatie zonder akkoord.
