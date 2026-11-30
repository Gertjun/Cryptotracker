# W62 – Modulaire financiële rekenkern

Start 30 november 2026. Geaccepteerde fase-1-baseline: b60e800eb3e07567e8b53caeb014b0c6432e4a51, Tests 46402622536 en PWA-Core validation 46402622510 success. Gebruiker akkoord met voortzetting; geen toestemming voor merge/release. Fysieke acceptatie blijft open.

| Stap | Scope | Acceptatie |
| --- | --- | --- |
| W62.1 | Inventarisatie en karakterisering | Afhankelijkheden, bron- en testgrenzen vastgelegd |
| W62.2 | Gemeenschappelijke FIFO-kern | computeCoin en coinStates gebruiken dezelfde pure reducer; F03–F07/F12/F13/F17/F20 behouden |
| W62.3 | Kasstromen en historische peildatum | Besluit over retrospectieve kasbasis versus ontbrekende openingskas; F21/F22 uitbreiden; geen stilzwijgende bronmutatie |
| W62.4 | Koerskwaliteit en waardering | Eén herbruikbare module, F01/F02/F08–F11/F16 behouden |
| W62.5 | Gegevensvalidatie | Eén bron voor legacy-import en Core-validator; F14/F23 en EA-06 behouden |
| W62.6 | W51 teststabiliteit | Testafhankelijkheden expliciet; geen blind verhogen timeouts of verwijderen dekking |
| W62.7 | Integrale acceptatie | Actuele head groen; documentatie, offline precache en fysieke beperkingen vastgelegd |

## Afhankelijkheden en grens

- computeCoin: TX, pfOf, txTime, isIn, K, validSaleFee, live, prices, quoteQuality, chP/chU; financiële lotverwerking scheiden van metadata en koersweergave.
- coinStates: dezelfde FIFO-regels, historische snapshots per transactie; geen tweede financiële algoritme.
- walletHistoryIssues: aparte walletadministratie; waarschuwingen per portefeuille/wallet/munt behouden.
- portfolio, cashEffect, noCashPf, snapshot, portfolioSeries: kasbasis en waarderingsdatum expliciet; huidige rapportages EUR, BTC-weergave via K; geen nieuwe methode zonder besluit.
- app.js is classic script; inspecteer bootstrap en scriptvolgorde vóór module-integratie. CSP self, geen inline scripts of framework. Nieuwe bestanden opnemen in SW-precache en cacheversie bij uitvoerbare wijzigingen. Core-pins onveranderd.
- tests/valuation.test.mjs gebruikt bronextractie en gesimuleerde afhankelijkheden; bij extractie echte module rechtstreeks testen en bestaande browserregressies behouden.
- Backups vooraf; bundel logische wijzigingen; actuele head CI controleren voor volgende wijziging.

## Technische eindcontrole

Broncommit 71d26e10c6d4c048e784a9b9ac3176f86b52dbdc: Tests 46414710284 en PWA-Core validation 46414710285 geslaagd.

| Stap | Bewijs |
| --- | --- |
| W62.1 | Afhankelijkheden hierboven |
| W62.2 | financial-fifo.js; beide adapters gebruiken dezelfde reducer; aanvullende differentiële test tegen bevroren fase-1-code toegevoegd |
| W62.3 | financial-cash.js; vaste kasbasis en cumulatieve tijdlijn; historische herclassificatie bij eerste kasboeking blijft een expliciete beperking |
| W62.4 | financial-valuation.js; huidige/historische waardering, deterministische bronkeuze |
| W62.5 | financial-validation.js; legacy en Core delen regels, Core-envelope blijft afzonderlijk |
| W62.6 | W51 atomische DOM/rekenvergelijking; één groene integrale run na correctie, langdurige stabiliteit niet bewezen |
| W62.7 | Aanvullende differentiële regressie vereist groene CI op nieuwe head |

```mermaid
flowchart TD
  A[app.js UI en adapters] --> F[financial-fifo.js]
  A --> C[financial-cash.js]
  A --> V[financial-valuation.js]
  A --> D[financial-validation.js]
  P[payload-validation.js Core-envelope] --> D
  P --> S[PWA-Core opslaggrens]
```

Classic scripts laden vóór app.js; Core importeert dezelfde validatiemodule. Modules zijn opgenomen in offline precache. Geen wijziging in Core-pin of gegevensschema. Resterend: fysieke acceptatie, historische openingskas en monitoring W51. Geen nieuwe boekhoudkundige methode aangenomen. Geen merge of release.

Technisch geaccepteerd door gebruiker op 64d2e5c1853ed1395a9368bff7e6450c0249e346 (30 november 2026), beperkingen behouden. Tests 46415266915 en Core validation 46415266931 geslaagd.
