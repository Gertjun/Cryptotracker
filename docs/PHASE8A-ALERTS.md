# Fase 8A – Alerts (W8/W16/W28)

W69 blijft eerste herstelprioriteit. Deze bundel bouwt uitsluitend pure rekenregels en validatie; nog geen nieuwe alerts opslaan of uitvoeren vanuit de UI.

- W8: ongerealiseerd FIFO-resultaat / resterende kostprijs in EUR, per munt en expliciete portefeuille. Geen alert bij nul kostprijs, gesloten positie, onvolledige FIFO of verouderde koers.
- W28: CoinGecko EUR 24-uursverandering, actuele waargenomen koers vereist.
- W16: actuele totale EUR-waarde alleen bij volledige waardering en kasbasis; 24-uursverandering voorlopig uitsluitend wanneer bezit en cash niet veranderden en beide waarderingen betrouwbaar zijn. Geen valse trigger door storting/opname. Flow-gecorrigeerde 24-uursberekening later beoordelen.
- Eenmalige grensbereiking, inclusief gelijkheid. Geen automatische transacties, geen externe server.
- Bestaande prijsalerts behouden formaat. Nieuwe records krijgen expliciete kind/threshold/pf waar nodig. Oudere clients kunnen nieuwe records afwijzen; release vereist compatibiliteitsstrategie en tests voordat UI opslag toestaat. Geen schema- of Core-versiewijziging in deze bundel.
- Nieuwe module in HTML en serviceworker-precache; cacheversie pas bij releasevoorbereiding wijzigen conform D85.
- Vijf unit-tests toegevoegd; CI nog niet uitgevoerd.

## Integratiebundel
Side-effect-free extendedAlertValue gebruikt expliciete bestaande portefeuille (geen terugval naar main), EUR ongeacht weergave-eenheid, actuele koersen en bestaande FIFO/kasdiagnose. 24h blokkeert bij iedere transactie in de periode en vereist een daadwerkelijk koerspunt maximaal één uur vóór de peildatum. Oude checkAlerts slaat getypeerde niet-prijsalerts expliciet over; nieuwe alertopslag/evaluatietrigger nog niet vrijgegeven. Legacy v5.4.0 validator vereist coinId en positieve price voor elk alertrecord; geen dummykoersen of verborgen opslagconstructies. Compatibiliteitsbesluit en synchronisatietests nodig vóór activering.

## Overgangscontrole
Expliciete, gedeelde gegevensversie v2, geen Core-schemawijziging. Normale v1-save blijft v1. Activatie via Instellingen > Synchronisatie vereist expliciete bevestiging dat alle installaties bijgewerkt zijn. Geen automatische apparaatversiedetectie. Oude validator weigert v2; dit is een veilige blokkade, geen garantie dat oude clients probleemloos blijven werken. Nieuwe actieve typed records alleen in v2. V2 blijft na verwijderen laatste alert; geen automatische downgrade. Nieuwe alertbediening nog open. Activatie nog niet gepubliceerd, tests open. 

## Bediening
Na v2-activatie: muntpagina + Uitgebreid (positie of marktbeweging); overzicht portefeuillealerts (waarde of 24h-beweging). Expliciete scope, grens en richting; validatie op opslaggrens, geen opslag bij privacy/lock/gewijzigde administratie. Prijsalerts blijven apart aanmaakbaar. Koersaanvragen omvatten ook actieve scopes buiten huidige selectie. Meldingsuitvoering en browservalidatie volgen; nog geen release.

## Meldingsuitvoering
Eenmalige hit/mod op inclusieve grens, uitsluitend op geldige actuele waarde, actieve v2 en uitgeschakelde privacy voor uitgebreide alerts. Generieke notificatie voor uitgebreide alerts en prijsalerts in privacy; details uitsluitend in app. Sinds vorige bezoek gebruikt getypeerde omschrijving en scopes. Geen achtergrondpush; gelijktijdige offline apparaten kunnen onafhankelijk melden vóór synchronisatie. Late actuele koersrespons na wijziging actieve data wordt verworpen. Browserregressie toegevoegd; uitvoering open.

## Auditcorrecties
Import bewaart v2 ook zonder typed records, vraagt bevestiging bij activatie uit back-up. Legacy restore behoudt hoogste versie. Core-herstel via UI blokkeert terugzetten van v1 nadat v2 actief is; v2-herstel vanuit v1 vereist bevestiging. Core-bestanden zelf ongewijzigd; concurrent herstel/sync nog te testen. W16 24h: reconstructie opening uit dezelfde CoinGecko marktrespons (actuele EUR-waarde / (1 + ch24/100)) bij ongewijzigde holdings/cash en volledige kasbasis. Geen afhankelijkheid van losse historische dagkoersen; uitkomst benadering, geen TWR. Ongeldige, ontbrekende of <= -100% beweging blokkeert; iedere transactie in 24h blokkeert. Tests nog open.

## Releasekandidaat v5.5.0
Volledige regressie en Core-validatie nog open. Praktijkacceptatie W69 vereist; test gegevensversie 1, activatie op alle bijgewerkte apparaten, synchronisatie v2, prijsalerts, privacy, herstelroutes en afwijzing oudere clients. Geen publicatie zonder akkoord.
