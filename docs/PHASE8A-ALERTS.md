# Fase 8A – Alerts (W8/W16/W28)

W69 blijft eerste herstelprioriteit. Deze bundel bouwt uitsluitend pure rekenregels en validatie; nog geen nieuwe alerts opslaan of uitvoeren vanuit de UI.

- W8: ongerealiseerd FIFO-resultaat / resterende kostprijs in EUR, per munt en expliciete portefeuille. Geen alert bij nul kostprijs, gesloten positie, onvolledige FIFO of verouderde koers.
- W28: CoinGecko EUR 24-uursverandering, actuele waargenomen koers vereist.
- W16: actuele totale EUR-waarde alleen bij volledige waardering en kasbasis; 24-uursverandering voorlopig uitsluitend wanneer bezit en cash niet veranderden en beide waarderingen betrouwbaar zijn. Geen valse trigger door storting/opname. Flow-gecorrigeerde 24-uursberekening later beoordelen.
- Eenmalige grensbereiking, inclusief gelijkheid. Geen automatische transacties, geen externe server.
- Bestaande prijsalerts behouden formaat. Nieuwe records krijgen expliciete kind/threshold/pf waar nodig. Oudere clients kunnen nieuwe records afwijzen; release vereist compatibiliteitsstrategie en tests voordat UI opslag toestaat. Geen schema- of Core-versiewijziging in deze bundel.
- Nieuwe module in HTML en serviceworker-precache; cacheversie pas bij releasevoorbereiding wijzigen conform D85.
- Vijf unit-tests toegevoegd; CI nog niet uitgevoerd.
