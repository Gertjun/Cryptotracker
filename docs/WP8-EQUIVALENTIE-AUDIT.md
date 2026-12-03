# Fase 8 – equivalentieaudit Cryptotracker

## Reeds aanwezige functionaliteit en behoudsgrenzen

| Werkpakket | Bron en onafhankelijk baselinebewijs | Besluit |
|---|---|---|
| WP8.1 | APP, lock, validator; 1.6.0 changelog: optionele syncdialoog, revisiebevestiging, thema’s, grafiekkaart | Pin 1.5.0 behouden tot fysieke pilotpoort |
| WP8.2 | app.js syncDetailsHTML/administrativeTimestamp en runtime.getSyncInfo; KT01–07 incl. twee kluizen | Core-contract is generiek; eigen adminUpdated, gegevensmutatie, aantallen en kasconflicten niet vervangen door één generieke tijd. 1.6.0 revisie-/doelwisselgedrag nog te verifiëren |
| WP8.3 | a11y.spec zes thema’s/Automatisch, mobile-layout W63.2–8, W68 en v5.2.1 kleurregressie; volledige baseline-CI #1207 | Bestaande UI voldoet binnen geteste scope; geen mechanische migratie naar drie Core-thema’s. Behoud themasleutels en lokale voorkeuren, zes kleurenpaletten en resultaatkleuren |
| WP8.4 | a11y, W37, W63.4c/f, allocatie/hover/marker, WV02 | Gerichte ontbrekende kruistest: alle vijf modi, gewone/vergrote grafiek, privacy en keyboard-ARIA; geen claim dat CSS-maskering encryptie of DOM-geheimhouding is |
| WP8.5 | calc WV01–03, W68, per-munt volle lijnen, valuta en ontbrekende waardering | Bestaande grafieken behouden; aanvullen met winst/verliespresentatie in EUR/USD/BTC en onbekende waarden, plus privacyzoom |
| WP8.6 | app.js en Core runtime/legacy-adapter versus generieke shell/dom/ui | Zie beslismatrix hieronder; geen bewezen volledig equivalente verwijdering in deze bundel |
| WP8.7 | acht financiële modules, payloadvalidator en bestaande 92 Node-referenties | Tijdelijke programmainvariant voor exacte modulebytes, volledige regressie; toekomstige inhoudelijke rekenwijziging alleen na beoordeling en bewuste herijking |
| WP8.8 | W67 indexequivalentie, W50 cache/wachtrij/offline | Nog afzonderlijke vergelijkende meting; niet meetbare winst claimen op ongewijzigde code |
| WP8.9 | 8 eerder bevestigde v5.7.0-praktijkproeven; CI #1207 92/92 + 350 browser, 44 skips | Nieuwe technische bundel volledig valideren; fysieke eindpoort en skipaudit blijven open |

## WP8.6 – kandidaatduplicatie en waarom voorlopig behouden

- **Geldnotatie**: Core dom.formatEuro/parseEuro werkt in integercenten; app money/signed/qtyf gebruikt eurogetallen, historische BTC-equivalenten, USD en variabele precisie. Niet uitwisselbaar; geen eenheidswijziging.
- **Datum en tijd**: Core formatWhen toont relatieve korte datum; syncTimestamp toont bekende volledige kalenderdatum inclusief seconden en Onbekend. Administratieve tijd en algemene gegevensmutatie zijn verschillend. Behouden.
- **Dialogen en focus**: eigen openSheet/closeSheet, renderPfZoom, keepFocus/focusKey ondersteunen formulierstaat, dialoogstack, selecties, grafiektokens en CSP. Gedeelde shell is een ander runtimecontract. Pas vervangen na gelijkwaardige focus/annulering/privacytests.
- **UI-generatie**: Core h/filterControl/card/emptyState produceert DOM-nodes; app gebruikt bestaande escaped HTML-rendering, eventdelegatie en view-state. Geen brede herschrijving voor theoretische codevermindering.
- **Beveiliging, sync en legacy**: actieve Core-runtime via bootstrap en legacy-adapter; fallbackpaden in app.js bedienen bestaande migratie/legacy-fixtures. Niet verwijderen op basis van naamoverlap. Eerst aantoonbare bereikbaarheid, migratie- en herstelbewijs; geen storageprefix, schema, passkeys, ledger, ID/mod of syncpad wijzigen. Core-bestanden blijven distributie-eigendom.
- **Thema/grafiek**: 1.6.0 is opt-in. Bestaande zes thema's en chartmodi zijn inhoudelijk rijker; gedeelde tokens/zoom mogen later alleen bij aantoonbaar behoud van alle voorkeuren, labels, privacy, valuta en financiële betekenis.

WP8.3 kandidaat technisch onderbouwd door bestaande volledige #1207 op ongewijzigde app.js/index.html; definitieve telling na nieuwe bundel. WP8.6 audit is geen toestemming om legacy-/Core-paden te verwijderen; harmonisatie blijft pilotafhankelijk waar contract wijzigt.
