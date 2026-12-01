# W69 – Herstel beschikbaarheid rendement (fase 8A)

Praktijkbevinding v5.4.0: Analyse → Rendement toont geen grafiek wegens onvolledige koersinformatie, ook na verversen/synchroniseren; rendementsmethoden leeg wegens openingskas/eerdere stortingen. Werkelijke brondata niet onderzocht; synthetische reproductie vereist.

Bronanalyse: `retChart` blokkeerde alle staven bij één onbekende periode. `reportingBasis.invalidAt` blokkeert periodeberekeningen vanaf eerste ongedekte kaspositie. `performanceBasis` blokkeert XIRR/TWR/drawdown gezamenlijk bij ontbrekende openingskas. Een latere eerste kasboeking kan eerdere trades retrospectief herclassificeren. Geen fictieve stortingen of nulwaarderingen.

Eerste wijziging: bekende perioden tonen, onbekende als vraagteken, geen cumulatieve lijn over gaten; zoomstatistieken uitsluitend over bekende perioden waar passend. Expliciete diagnose van eerste trade/first cash en negatieve kas. Volgende: diagnose koersdekking per munt/datum, kasbasis en afzonderlijk betrouwbaar berekenbare methoden, gerichte regressietests. Fysieke praktijkacceptatie vereist voor deze bevinding. Geen merge of publicatie zonder akkoord.
