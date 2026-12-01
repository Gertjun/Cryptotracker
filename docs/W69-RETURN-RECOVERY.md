# W69 – Herstel beschikbaarheid rendement (fase 8A)

Praktijkbevinding v5.4.0: Analyse → Rendement toont geen grafiek wegens onvolledige koersinformatie, ook na verversen/synchroniseren; rendementsmethoden leeg wegens openingskas/eerdere stortingen. Werkelijke brondata niet onderzocht; synthetische reproductie vereist.

Bronanalyse: `retChart` blokkeerde alle staven bij één onbekende periode. `reportingBasis.invalidAt` blokkeert periodeberekeningen vanaf eerste ongedekte kaspositie. `performanceBasis` blokkeert XIRR/TWR/drawdown gezamenlijk bij ontbrekende openingskas. Een latere eerste kasboeking kan eerdere trades retrospectief herclassificeren. Geen fictieve stortingen of nulwaarderingen.

Eerste wijziging: bekende perioden tonen, onbekende als vraagteken, geen cumulatieve lijn over gaten; zoomstatistieken uitsluitend over bekende perioden waar passend. Expliciete diagnose van eerste trade/first cash en negatieve kas. Volgende: diagnose koersdekking per munt/datum, kasbasis en afzonderlijk betrouwbaar berekenbare methoden, gerichte regressietests. Fysieke praktijkacceptatie vereist voor deze bevinding. Geen merge of publicatie zonder akkoord.

Tweede bundel: periodegegevens onderscheiden kasbasis, onbekende koers/bezit en geschatte koersen. Bij ontbrekende kasbasis aparte FIFO-cryptoresultaatgrafiek en tabel, uitsluitend wanneer begin- en eindwaarde en FIFO bekend zijn. Geen vermenging met totaalresultaat; geen XIRR/TWR op fictieve kasbasis. Kasboekingskosten uitgesloten. Geen cumulatieve lijn bij gaten, ook niet in zoomlegenda. Tests open.

Derde bundel: gedeelde kasdiagnose per portefeuille (eerste ongedekte transactie, laagste geregistreerde stand); gebruikt door rapporten en rendementsmethoden. Herstelknop opent leeg stortingsconcept zonder vooraf ingevuld bedrag of automatische opslag. Twee browserregressies toegevoegd (kasbasis/FIFO en grafiekgaten). Werkelijke kasboekingen alleen uit afschriften. Tests nog niet uitgevoerd.

Vierde bundel: handmatige historische koersaanvulling voor munten met niet-waargenomen periodegrenskoers binnen 365 dagen; alleen bestaande bezitsadministratie, unieke munt-ID's, bestaande fetchChart/queue/cache, geen hogere API-limieten. Geen gegarandeerd herstel van oude/ongeldige koersdata. Ook cumulatieve legenda en schaal gecorrigeerd. Browservalidatie open.

Integratiecontrole: late grafiekrespons wordt verworpen als actieve data/cache-identiteit is veranderd of kluis vergrendeld. Herstelactie stopt ook bij privacy. Regressietest voor late respons toegevoegd; nog niet uitgevoerd.
