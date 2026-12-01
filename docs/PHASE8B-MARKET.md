# Fase 8B – Marktinformatie (W25/W26)

Startbasis v5.5.1, main dd39f57f4052eb98aca381a4cbeecccb602d6249. Scope uit ROADMAP: W25 totale cryptomarkt en aandeel bitcoin met 24-uursverandering; W26 procentuele koersverandering per volglijstmunt sinds toevoegen. Geen beleggingsadvies, geen automatische transacties.

## Aanpak
- W25: bestaande CoinGecko-infrastructuur en limieten hergebruiken. Marktwaarde EUR, marktkapitalisatieverandering 24 uur, BTC-dominantie in procenten. Dominantieverandering alleen als twee vergelijkbare metingen met passende tijdsdekking beschikbaar zijn; anders onbekend. Bron- en meettijd tonen, offline laatst bekende gegevens onderscheiden. Publieke marktdata, geen persoonlijke gegevens naar externe diensten.
- W26: vast waarnemingsmoment en EUR-referentiekoers bij toevoegen; bestaande lijstitems zonder betrouwbare historische referentie niet stilzwijgend op nul zetten. Alleen een aantoonbare historische koers bij bekende toevoegdatum of expliciet nieuw meetmoment; compatibiliteit met bestaande gesynchroniseerde gegevens eerst controleren. Modificatietijd is geen bewezen toevoegdatum. Verwijderen/hernieuwd toevoegen expliciet afhandelen. Groen/rood en onbekend conform D86.
- Geen wijziging aan Core-pin, productiegegevens, rendement of kaslogica. Eerst compatibiliteit en bestaande cache/synchronisatie inspecteren. Gerichte tests, vervolgens D85. Geen merge of publicatie zonder akkoord.

Status: gebouwd, releasekandidaat v5.6.0; CI en acceptatie open.

## W25 implementatie
CoinGecko /global via bestaande cg-queue, lage prioriteit, maximaal één refreshcyclus per uur (bestaande begrensde transportretries blijven). Publieke lokale cache maximaal 96 waarnemingen/3 dagen, bronmoment, oud/offline, valide waarden, geen vaultmutaties. EUR-marktwaarde; API levert 24h-marktverandering in USD, expliciet gelabeld (geen EUR-verandering geclaimd). Dominantieverschil in procentpunten bij bronmoment binnen 30 minuten van 24 uur geleden, werkelijke tijdafstand getoond. Overzichtblok verplaatsbaar/verbergbaar, ook bij lege portefeuille zichtbaar. Geen extra persoonlijke verzoekgegevens. Browsertest geschreven, nog niet uitgevoerd.

## W26 implementatie eerste bundel
Optionele vlakke velden in bestaande watch-records (followedAt, followPending, followPrice, followQuoteAt, followMeasuredAt), geen gegevensversieverhoging. Actuele EUR-koers als vast meetpunt, anders eerste betrouwbare koers na toevoegen; meetmoment expliciet, geen terugdatering. Bestaande items zonder bewijs blijven onbekend met expliciete startactie in muntdetail. Verwijderen stopt wachtende meting; opnieuw volgen reset referentie. Mobiele volglijst, desktop bestaande muntkolom (geen verschuiving gedeelde kolommen) en muntdetail tonen EUR-verandering, kleurcodering en meetmoment. Oude clients negeren optionele velden; bestaande recordmerge gebruikt mod, oude concurrerende wijzigingen kunnen optionele velden verliezen; verdere compatibiliteits- en interactietests nodig. Geen persoonlijke watch-resultaten in privacy. Browsertest geschreven, nog niet uitgevoerd.

## Compatibiliteit en regressies
Optionele watchvelden blijven binnen huidige recordvorm en v1/v2-payload; Node-test voor pure validatie en JSON-roundtrip, browsergevallen voor vaste referentie, opnieuw volgen, ongeldige referentie, privacy en merge. Onbekende/malformed optionele referentie wordt niet gebruikt; geen blokkade van gehele kluis. Oude client die record wijzigt kan referentie verliezen of na opnieuw volgen oude referentie behouden (oude client kent meetsemantiek niet); daarom alle apparaten bijwerken voor gebruik van W26, geen gegevensversiemigratie of garantie van identieke mixed-version metingen. Bestaande fetchPrice-pad behouden met owner/lock-controle; mislukte publieke marktrefresh behoudt cache en wordt begrensd. Lege portefeuille heeft nu toegang tot Overzicht indelen. Syntaxis gecontroleerd; CI nog open.

## Releasevoorbereiding
Versiebump app/config/serviceworker/changelog conform release.py via GitHub API. Bij geslaagde koersaanvragen alleen referenties vastleggen voor daadwerkelijk ontvangen munten. Gerichte browsertests en payloadtest opgenomen. Geen nieuwe Core-versie of schema. Volledige validatie op de definitieve head conform D85. Geen merge/publicatie zonder toestemming.

## Afsluiting 1 december 2026
Releasehead f2357ffdfab7e82335f6097bf5b12d037258ffeb: Tests 46670112280 en Core 46670112577 geslaagd. Gebruiker accepteerde v5.6.0 expliciet inclusief beperkingen en overslaan fysieke praktijkacceptatie. PR #100 gemerged op f4b6b78ff98464a4c9d619c80a73213eb2a9a9ec; Pages-publicatie niet afzonderlijk geverifieerd. Fase 8 afgesloten met resterende wensen uitgesteld (D88).
