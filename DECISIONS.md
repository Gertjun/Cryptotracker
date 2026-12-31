# DECISIONS – Crypto Portfolio

Logboek van belangrijke keuzes: wat er besloten is, waarom, en wat er niet gekozen is. **Lees dit voordat je iets verandert dat hieronder staat.** Wil je een besluit terugdraaien, voeg dan een nieuw besluit toe dat het vorige vervangt; pas oude besluiten niet stilletjes aan.

Vorm: `D<n> – titel (datum, versie)` · **Besluit** · **Waarom** · **Niet gekozen**.

---

### D1 – Eén statische web-app op GitHub Pages, zonder server of build-stap (okt 2026, v1)
- **Besluit:** HTML, CSS en JS als losse bestanden, zonder framework of bundler. GitHub Pages host de app.
- **Waarom:** gratis, Geert kan zelf uploaden, en er is niets te onderhouden.
- **Niet gekozen:** Vercel. In een andere sessie overwogen om de app openbaar te maken, maar Geert blijft voorlopig bij GitHub Pages. Gevolg: server-afhankelijke functies, zoals meldingen wanneer de app gesloten is, staan onder "Bewust niet op de lijst" in de roadmap.

### D2 – Versleutelde synchronisatie via één bestand in een privé-GitHub-repository (okt 2026, v1)
- **Besluit:** alle gegevens in één JSON-bestand, versleuteld met AES-256-GCM. De sleutel komt via PBKDF2 (250.000 rondes) uit een wachtwoord dat alleen de gebruiker kent. Samenvoegen gebeurt per item: de nieuwste `mod` wint, en verwijderingen worden als grafsteen bewaard.
- **Waarom:** geen eigen server nodig; GitHub ziet alleen versleutelde data; de geschiedenis (commits) geeft gratis "eerdere versie terugzetten".
- **Aanvulling (3.7.4):** bij precies hetzelfde tijdstip wint verwijderen, anders kan iets verwijderds terugkomen.

### D3 – FIFO voor kostprijs en resultaat (okt 2026, v1)
- **Besluit:** verkopen boeken de oudste aankopen eerst af. Kosten tellen mee in de aankoopprijs.
- **Waarom:** sluit aan bij hoe brokers en de Belastingdienst meestal rekenen, en geeft resultaat per transactie.

### D4 – JavaScript in een apart `app.js` met strikte CSP (22 okt 2026, 1.0.11)
- **Besluit:** `script-src 'self'`, geen inline scripts of event handlers. Verbindingen alleen met de eigen site, CoinGecko en api.github.com.
- **Waarom:** het GitHub-token en het wachtwoord kunnen dan niet naar een andere server lekken, ook niet bij kwaadaardige code.
- **Gevolg:** nieuwe externe diensten moeten in de CSP-meta in `index.html` worden toegevoegd.

### D5 – Weergave in €, $ of ₿ alleen als weergave (23 okt 2026, 1.4.0)
- **Besluit:** gegevens blijven in euro. Bitcoin-weergave rekent elke transactie om tegen de bitcoinkoers van dat moment (`K(t)`). Rapporten, formulieren en calculators blijven in euro.
- **Waarom:** de administratie en belasting gaan in euro; de ₿-weergave laat zien of je beter deed dan bitcoin aanhouden.

### D6 – Meerdere portefeuilles als label in één dataset (23 okt 2026, 2.0.0)
- **Besluit:** een transactie, doel, plan of doelverdeling krijgt `pf`; geen `pf` betekent de hoofdportefeuille. Volglijst, prijsalerts en koersarchief zijn gedeeld. "Alles samen" is een weergave.
- **Waarom:** sync, back-up en geschiedenis blijven ongewijzigd, en oude gegevens hoeven niet omgezet te worden.
- **MAJOR:** alle apparaten moesten eerst bijgewerkt worden.

### D7 – Rapporten in tabbladen (23 okt 2026, 2.2.0 en 2.3.0)
- **Besluit:** Rendement (terugkijken), Analyse (vergelijken en scenario's), Plannen (vooruitkijken) en Administratie (controleren en bewaren). Hash-route `#rapporten/<tab>`; het laatste tabblad wordt onthouden.
- **Niet gekozen:** een extra knop in de onderbalk, want die is voor wat je dagelijks gebruikt.

### D8 – iOS-statusbalk: effen statusbalk plus 40 punten ruimte (23 okt–27 okt 2026, 3.0.0 en 3.8.2)
- **Besluit:** `apple-mobile-web-app-status-bar-style: default` (3.0.0), plus in de app op het beginscherm 40 punten extra ruimte bovenin (3.8.2, alleen bij `navigator.standalone`, niet in liggende stand op de iPhone).
- **Waarom:** iOS 26/27 vervaagt een strook onder de statusbalk die geen CSS kan weghalen. 14 punten (v78) was te weinig. De effen balk alleen hielp volgens Reddit, maar niet bij Geert.
- **Status:** nog niet bevestigd door Geert. Moet de waarde anders, pas dan alleen `--top-extra` aan.

### D9 – Versienummering `MAJOR.MINOR.PATCH`, met terugwerkende kracht (26 okt 2026, 3.5.2)
- **Besluit:** dezelfde regels als Geerts andere web-apps. v1–v89 zijn omgezet: v89 = 3.5.1, v70 = 2.0.0, v79 = 3.0.0. In de changelog staat "voorheen vNN".
- **Waarom:** het versienummer zegt dan of je iets moet doen.

### D10 – Updates direct binnen: netwerk eerst met `cache: 'no-cache'` (26 okt 2026, 3.3.2)
- **Besluit:** de service worker vraagt bij elk bestand de server of het veranderd is, en haalt bij installatie alles vers op (`cache: 'reload'`). Registratie gebeurt met `updateViaCache: 'none'`; controle elke 30 minuten en bij terugkeer.
- **Waarom:** GitHub Pages laat browsers 10 minuten cachen, waardoor de laptop op een oude versie bleef. Nagebootst in `tests/specs/update.spec.mjs`.

### D11 – Percentages in de grafiek = percentages in de tabel (26 okt 2026, 3.5.1 en 3.5.5)
- **Besluit:**
  - **% per munt** = (waarde − kostprijs van wat je nog hebt) / kostprijs, op elk moment, zoals de tabel Bezittingen. Bijkopen en verkopen tellen dus mee.
  - **% Totaal** = (waarde crypto − geïnvesteerd) / geïnvesteerd, zoals "Totaal ongerealiseerd".
  - Een munt telt pas vanaf het eerste bezit.
- **Waarom:** Geert wilde dat het laatste punt van de lijn klopt met het getal in de tabel.
- **Niet gekozen:** koersverandering sinds het begin van de periode (3.3.0) en tijdgewogen rendement (3.5.0). Beide verwarden.
- **Schaal:** 1U, 4U en 24U schalen op de lijn zelf, niet vanaf 0 (aangevuld in D49: geïnvesteerd telt mee als de as daardoor hooguit 3× zo hoog wordt).

### D12 – CoinGecko-tempo met emmer en globale pauze (27 okt 2026, 3.8.1)
- **Besluit:** zonder sleutel 6 direct en daarna 15 per minuut, met Demo-sleutel 10 en daarna 30. Bij 429 pauzeert de hele wachtrij (standaard 15 s, want CoinGecko stelt `Retry-After` niet beschikbaar voor de browser). Achtergrondwerk heeft lage prioriteit. Grafieken worden langer gecachet.
- **Waarom:** de publieke limiet is ongeveer 5–15 per minuut; voorheen liep je met veel munten snel tegen "even druk" aan.
- **Afweging:** de eerste keer laden duurt langer (10–15 s zonder sleutel). Tests gebruiken `__cgFast`.

### D13 – Koppelcode zonder QR (27 okt 2026, 3.8.0)
- **Besluit:** de instellingen worden versleuteld met een willekeurige pincode van 8 tekens (zonder 0/O/1/I/L). De code wordt gekopieerd en geplakt; de pincode wordt overgetypt.
- **Waarom:** op iOS opent een gescande QR-code Safari en niet de app op het beginscherm, die zijn eigen opslag heeft.

### D14 – Tests in de repository met nep-CoinGecko en vaste klok (27 okt 2026, 3.7.4)
- **Besluit:** Playwright en axe-core in `tests/`, GitHub Actions bij elke push, telefoon en laptop. De datum staat vast op 26 okt 2026.
- **Waarom:** de tests zijn herhaalbaar, onafhankelijk van echte koersen en limieten, en werken voor elke volgende sessie of persoon.
- **Let op:** wachttijden in de app gebruiken `performance.now()` (monotoon), omdat de vaste testklok `Date.now()` bevriest.

### D15 – Indeling per schermbreedte (24–27 okt 2026, 3.1.0, 3.7.5 en 3.9.2)
- **Besluit:**
  - **< 700 px (telefoon):** één kolom.
  - **700–999 px (tablet):** telefoonopbouw, maar breder met kaarten in twee kolommen.
  - **1000–1399 px (kleine laptop):** zijbalk, de grafiek over de volle breedte en de kaarten eronder.
  - **≥ 1400 px (laptop):** twee kolommen. Op de munt-pagina links de grafiek met calculator en verkoopsimulator, rechts resultaat, marktinformatie en alerts.
- **Waarom:** steeds naar aanleiding van screenshots van Geert met te veel lege ruimte of te krappe blokken.
- **Aanvulling (3.10.3):** blokken naast elkaar op de munt-pagina zijn even hoog. Op de laptop eindigen beide kolommen gelijk: links rekken de hulpmiddelen mee, rechts het onderste blok (Prijsalerts).

### D16 – Documentatie voor volgende sessies (27 okt 2026)
- **Besluit:** `NOTES.md` (stand van zaken), `DECISIONS.md` (dit bestand) en `CLAUDE.md` (werkafspraken). Claude leest aan het begin van een sessie alleen deze bestanden en de relevante code, en werkt ze aan het eind bij.
- **Waarom:** de chatgeschiedenis is te lang om steeds te lezen.

### D17 – Code uit de GitHub-repository in plaats van een zip (27 okt 2026, 3.10.3)
- **Besluit:** Claude koppelt aan het begin van een sessie de openbare repository `Gertjun/Cryptotracker` en leest daaruit de code.
- **Waarom:** Geert hoeft niet elke sessie een zip te sturen, en de code is altijd de versie die hij heeft geüpload.
- **Niet gekozen:** de code in de projectkennis zetten; die loopt achter en kost bij elke chat ruimte.
- **Let op:** Claude kan alleen lezen, niet pushen. Geert uploadt de zip nog steeds zelf.

### D18 – Claude zet wijzigingen als voorstel op GitHub (28 okt 2026, vult D17 aan)
- **Besluit:** Claude heeft schrijfrechten op `Gertjun/Cryptotracker`. Wijzigingen gaan op een eigen branch (`claude/...`) met een pull request. Geert kijkt en drukt op "Merge"; pas dan staat het live.
- **Waarom:** geen zip downloaden en uploaden meer, en geen bestanden (zoals `.github`) die onderweg wegvallen. De tests draaien vanzelf bij elk voorstel.
- **Niet gekozen:** rechtstreeks op `main` pushen; dan staat een fout meteen in de app.

### D20 – Kolommen van Bezittingen instelbaar met ↑↓-knoppen, gesynchroniseerd (28 okt 2026, 3.11.0)
- **Besluit:** knop "Kolommen aanpassen" boven de tabel Bezittingen (alleen vanaf 1000 px; op telefoon en tablet is het een lijst). Een blad met per kolom een vinkje (tonen) en ↑↓-knoppen, plus "Standaard herstellen". Munt staat vast vooraan. Opgeslagen in `data.cfg.hcols`, dus gelijk op alle apparaten.
- **Waarom:** Geert wilde de volgorde zelf kunnen kiezen, en op alle apparaten hetzelfde.
- **Niet gekozen:** kolomkoppen versleepbaar maken. Slepen werkt slecht op een touchscreen en is niet met het toetsenbord te bedienen (WCAG 2.5.7). Ook niet in `settings`, want dat is per apparaat.
- **Let op:** `data.cfg` voegt als geheel samen; overschrijf het nooit zonder de bestaande velden mee te nemen (bij het opslaan van de CoinGecko-sleutel ging dat mis, opgelost in 3.11.0).

### D21 – Volglijst als tabel met dezelfde kolommen als Bezittingen (28 okt 2026, 3.12.0)
- **Besluit:** op de laptop toont de Volglijst dezelfde tabel als Bezittingen, met dezelfde kolomkeuze (D20). Aantal, Waarde, Geïnvesteerd, Winst/verlies en % staan op 0; Gem. prijs is "–" (er is geen aankoop). Openstaande prijsalerts staan klein onder de munt. De kolommen staan precies onder die van Bezittingen. Op de telefoon blijft de lijst.
- **Waarom:** Geert wilde dezelfde kolommen, zodat de twee tabellen als één overzicht lezen.
- **Niet gekozen:** sorteren via de kolomkoppen van de Volglijst (die sorteren Bezittingen, dat zou verwarren).

### D22 – Kolommen 1 uur, 4 uur en 1 jaar (28 okt 2026, 3.13.0)
- **Besluit:** 1 uur staat standaard aan; 4 uur en 1 jaar staan standaard uit en zet je aan via Kolommen aanpassen. 1 uur en 1 jaar komen gratis mee in de bestaande koersaanvraag. 4 uur wordt berekend uit de 24-uursgrafiek per munt (koers nu t.o.v. het punt het dichtst bij 4 uur geleden).
- **Waarom:** Geert wilde de korte en lange termijn zien, zonder dat de tabel standaard te vol wordt.
- **Afweging:** 4 uur kost één extra verzoek per munt per 5 minuten (lage prioriteit, CoinGecko-emmer uit D12), daarom alleen als de kolom aan staat. Lukt het ophalen niet, dan staat er "–" en wordt het pas na 5 minuten opnieuw geprobeerd.
- **Ook:** de ruimte tussen de kolommen van Bezittingen is iets kleiner (7 px), zodat alles op een laptop van 1440 px past.

### D23 – Ingevuld totaalbedrag is leidend bij opslaan (29 okt 2026, 3.13.1)
- **Besluit:** is het totaalbedrag één van de twee laatst ingevulde velden (van totaal/aantal/koers), dan bewaart `saveTx()` de koers onafgerond als (totaal ∓ kosten) / aantal. Het koersveld toont nog steeds een afgeronde koers.
- **Waarom:** de afgeronde koers (8 cijfers) gaf een bewaard totaal als 29,98999…, met een melding bij Controle en cash een paar cent negatief. Het bedrag van het afschrift moet op de cent kloppen.
- **Niet gekozen:** een apart totaalveld in de transactie bewaren; dan zou het gegevensmodel en de synchronisatie veranderen.

### D24 – Tabellen en grafieken passen op het scherm (29 okt 2026, 3.13.2, vervangt de schuifbalk uit D20/D21)
- **Besluit:** geen schuifbalk opzij. In tabellen staat de munt als ticker (BTC) met de naam als tooltip; de kolommen zijn iets compacter. Past een tabel daarna nog niet, dan verbergt `fitTables()` eerst de minst belangrijke kolommen (`data-p`, hoogste eerst) en zegt onder de tabel welke. Transacties: Broker · notitie, Kosten, Koers, Waarde nu, Aantal, %. Bezittingen: 1 jaar, 4 uur, 30 dagen, 1 uur, Gem. prijs, 7 dagen, Geïnvesteerd, Aantal, Koers, 24 uur, %. Datum, munt, type, totaal, waarde en winst/verlies blijven altijd. Op 1440 px past alles.
- **Waarom:** Geert wilde alles op het scherm zien zonder opzij te schuiven.
- **Niet gekozen:** een kleiner lettertype overal (minder leesbaar), of de zijbalk smaller maken op een kleine laptop (verandert de indeling uit D15). Het vergrote venster Rendement per dag of week schuift op een telefoon nog wel opzij: 90 dagen naast elkaar zijn daar niet leesbaar.

### D25 – Indeling: Analyse in plaats van Rapporten, en rustiger per schermformaat (29 okt 2026, 3.14.0, vult D7 en D15 aan)
- **Besluit:**
  - Het hoofdtabblad Rapporten heet **Analyse** (`#analyse/<tab>`). Het tabblad dat Analyse heette heet **Vergelijken**, zodat er geen "Analyse › Analyse" staat. Oude adressen (`#rapporten/…`) worden omgezet.
  - Drie hoofdtabbladen blijven: Overzicht, Transacties, Analyse. Plannen (als je doelen en vaste inleg vaak gebruikt) of Markt (volglijst, alerts) worden pas een eigen tabblad als ze groter worden.
  - Telefoon: filters en totalen bij Transacties achter de knop Filter; op de munt-pagina (ook tablet) de transacties vóór de rekenhulpen; tabbladen van Analyse onder 400 px in twee rijen.
  - Tablet: het blok met cijfers naast Cash staat ook daar (niet alleen op de laptop).
  - Vanaf 700 px: de regel onder de totale waarde is onzichtbaar en verschijnt bij het aanwijzen van de grafiek (de ruimte blijft gereserveerd, zodat de grafiek niet verspringt). Het blok naast de grafiek kreeg "Waarde crypto".
  - Laptop: op het Overzicht geen muntenlijst in de zijbalk; kolomkoppen van tabellen blijven bovenin staan.
- **Waarom:** Geert vroeg om de indeling na te lopen op laptop, iPad en iPhone; dubbele informatie weg en sneller bij de transacties.
- **Niet gekozen:** de regel onder de totale waarde helemaal weghalen (dan verdwijnt de uitsplitsing per moment bij het aanwijzen van de grafiek); de tabbladnamen inkorten ("Admin.").

### D26 – Zes thema's, per apparaat (29 okt 2026, 3.15.0)
- **Besluit:** Instellingen › Weergave heeft Automatisch plus zes thema's: drie donkere (Donker, Zwart, Nachtblauw) en drie lichte (Licht, Zacht, Hoog contrast). Bij Automatisch kies je per stand van het apparaat welk thema (`settings.themeD`, `settings.themeL`). Een thema is een set kleurvariabelen op `:root.th-<naam>`; lichte thema's krijgen ook `.light`, zodat alle bestaande regels voor licht blijven gelden.
- **Waarom:** Geert vroeg om meer thema's. Door alleen variabelen te wisselen blijft elke nieuwe kleur in de app vanzelf goed in alle thema's.
- **Per apparaat** (in `settings`, niet in `data.cfg`): Geert gaf geen voorkeur; zo kun je op de telefoon een ander thema hebben dan op de laptop, zoals voorheen.
- **Contrast:** elk thema haalt minstens 4,5:1 voor tekst; de axe-test draait voor alle thema's.
- **Niet gekozen:** een vrij kiesbare accentkleur (dan is het contrast niet te garanderen). De grafiekkleuren (`PAL`) zijn in alle thema's gelijk.

### D27 – Rendementskalender per dag, week, maand of jaar (29 okt 2026, 3.16.0)
- **Besluit:** dezelfde knoppen Dag/Week/Maand/Jaar als bij Rendement (`settings.calU`, per apparaat). Dag: een maand per keer (`settings.calMonth`). Week en Maand: een jaar per keer (`settings.calYear`); weken volgens de agenda (ISO, week 1 kan eind december beginnen), 7 per rij. Maand en Jaar: 4 per rij (`.cal-4`). Jaar: alle jaren, zonder bladeren. Per week/maand/jaar hele euro's vanaf € 10, zodat het in een vakje past.
- **Waarom:** Geert wilde dezelfde keuze als bij het blok Rendement.
- **Niet gekozen:** weken per maand tonen (dan maar 4–5 vakjes per keer).

### D28 – Volglijst sorteren via de kolomkoppen (30 okt 2026, 3.17.0, vervangt "Niet gekozen" in D21)
- **Besluit:** de Volglijst heeft een eigen sortering (`settings.wsort = {k, d}`, per apparaat), los van Bezittingen (`settings.sort`). Klik op een kolomkop: eerste klik hoog → laag, nog een klik laag → hoog (pijl ↓/↑, `aria-sort`). Munt sorteert eerst A → Z. Alleen kolommen met `ws:1` in `HCOLS` (Koers en de procentkolommen) zijn klikbaar; munten zonder waarde staan altijd onderaan. De lijst op de telefoon volgt dezelfde volgorde (`watchSorted()`).
- **Waarom:** Geert vroeg erom. Het bezwaar uit D21 (klikken op de Volglijst zou Bezittingen sorteren) geldt niet meer, omdat de sortering los staat.
- **Niet gekozen:** sorteren op Aantal, Waarde, Geïnvesteerd en resultaat (altijd 0 bij de Volglijst); het tweerichtingssorteren ook bij Bezittingen (niet gevraagd).

### D29 – Nieuwe wachtwoorden minimaal 12 tekens (30 okt 2026, 3.17.1)
- **Besluit:** een nieuw versleutelwachtwoord (GitHub) en een nieuw herstelwachtwoord (vergrendeling) hebben minimaal `PW_MIN` = 12 tekens, met een sterkte-indicator (`pwStrength`) en een oogje (`pwField`, `pwEye`). Een kort versleutelwachtwoord mag alleen als er op GitHub al een bestand staat (`saveSyncForm` controleert dat), want dan is het het bestaande wachtwoord.
- **Waarom:** het versleutelde bestand staat op GitHub; wie het heeft, kan onbeperkt wachtwoorden proberen. Voorheen was er voor het versleutelwachtwoord geen minimum.
- **Niet gekozen:** zwakke wachtwoorden weigeren boven de 12 tekens (de indicator is advies); bestaande korte wachtwoorden blokkeren (dan kun je een apparaat niet meer koppelen).

### D30 – Synchroniseren 20 seconden na een wijziging en direct bij verlaten (30 okt 2026, 3.17.1, vult D2 aan)
- **Besluit:** `scheduleSync()` wacht 20 s (was 1,5 s). `flushSync()` synchroniseert direct bij `visibilitychange` (verborgen) en `pagehide`. Daarnaast `navigator.storage.persist()` bij het starten.
- **Waarom:** elke synchronisatie is een commit met het hele bestand; tien wijzigingen gaven tien commits. Nu worden ze één.
- **Afweging:** een ander apparaat ziet een wijziging hooguit 20 s later, tenzij je de app verlaat.

### D31 – Tabbladen voegen elkaars wijzigingen samen (30 okt 2026, 3.18.0)
- **Besluit:** `otherTab()` luistert naar het `storage`-event. Slaat een ander tabblad gegevens op (`cpt.data`, of met vergrendeling `cpt.vault`, ontsleuteld met de eigen `DEK`), dan voegt dit tabblad ze samen met `merge()` en tekent opnieuw. Had dit tabblad iets extra, dan slaat het de samengevoegde stand op. Verandert `cpt.lock`, dan laadt het tabblad opnieuw.
- **Waarom:** elk tabblad hield een eigen kopie; het laatst opgeslagen tabblad won.
- **Niet gekozen:** het andere tabblad vergrendelen of alleen-lezen maken (onhandig op de laptop).

### D32 – Gegevensversie `DATA_V` (30 okt 2026, 3.19.0)
- **Besluit:** `data.v` = `DATA_V` (nu 1). Ziet de app gegevens met een hogere `v` (GitHub, ander tabblad of back-up), dan synchroniseert hij niet meer en toont hij bovenin "Vernieuw de app" (`showTooNew`, `tooNew`). `merge()` bewaart ook onbekende onderdelen van de gegevens.
- **Waarom:** een oudere app-versie liet bij het samenvoegen onderdelen weg die hij niet kende, en schreef dat terug naar GitHub.
- **Regel:** verhoog `DATA_V` als een nieuwe versie gegevens bewaart die een oudere versie niet goed kan samenvoegen (nieuwe lijst, andere betekenis van een veld). Een nieuw veld binnen een transactie of lijst-item hoeft dat niet: hele items blijven bewaard.

### D33 – Back-up via deelmenu, inhoud verbergen, Face ID na koppelen (30 okt 2026, 3.19.1)
- **Besluit:** `download()` gebruikt op een aanraakscherm het deelmenu (`navigator.share` met een bestand), anders een gewone download. Met vergrendeling aan krijgt `body` de klasse `.shield` zodra de app verborgen wordt (lege achtergrond voor de app-wisselaar). Na het koppelen met een koppelcode biedt de app de vergrendeling aan als passkeys werken.
- **Waarom:** downloads lopen vast in de app op het beginscherm van iOS; de app-wisselaar toonde bedragen.

### D34 – Bewust niet gedaan uit de review van 30 okt 2026
- **Verwijderd-markeringen opruimen:** niet doen. Het zijn korte id's (± 15 kB per 1.000), en opruimen kan verwijderde transacties terugbrengen via een apparaat dat lang offline was.
- **"1.250" lezen als duizend tweehonderdvijftig:** niet doen. `num()` leest "12,50" en "1.250,00" al goed; "1.250" zonder komma blijft 1,25, omdat je bij aantallen munten ook "0.125" typt.
- **Wachtrij voor opslaan:** al aanwezig (`vaultQ`); zonder vergrendeling is opslaan direct.
- **Knop "vorige versie herstellen":** al aanwezig sinds de functie Eerdere versie terugzetten (`openVersions`).

### D35 – Claude pusht rechtstreeks naar `main` (30 okt 2026, vervangt D18)
- **Besluit:** Claude zet een nieuwe versie direct op `main`, zonder branch en pull request. Eerst de tests lokaal (Playwright en html-validate); alleen als die groen zijn, wordt er gepusht. Geen zip meer.
- **Waarom:** Geert moest elke keer een voorstel mergen; dat is een extra stap zonder dat hij de code zelf beoordeelt.
- **Afweging:** een fout staat meteen live, omdat er geen controle meer vóór `main` is. Daarom de tests lokaal vóór elke push; de tests op GitHub draaien daarna nog eens. Misgegaan? Zet de vorige versie terug met een nieuwe versie (`git revert`).
- **Niet gekozen:** automatisch mergen zodra de tests op GitHub groen zijn (meer instellingen voor weinig winst).

### D36 – Deze app draait niet op de PWA-template (30 okt 2026, 3.19.1)
- **Besluit:** Crypto Portfolio blijft gebouwd zoals hij is: `app.js` en `index.html`, gegevens met `id`/`mod`, bedragen als gewone getallen in euro, eigen synchronisatie, tabbladen, gegevensversie en privacyscherm (D29–D33). De projectinstructies in claude.ai zijn hierop aangepast en zeggen dat expliciet; regels die alleen voor de template gelden (`js/core/`, `js/config.js`, `ctx.update`, centen, `createdAt`/`updatedAt`, `saveFile()`) gelden hier niet.
- **Waarom:** Geert had de projectinstructies vervangen door die van zijn PWA-template (zoals bij Vaste Lasten). Die beschrijven een andere opbouw; letterlijk volgen zou bestanden zoeken die niet bestaan, of de gegevens raken.
- **Niet gekozen:** de app ombouwen naar de template. Dan moeten alle gegevens worden omgezet (euro's naar centen, `mod` naar `updatedAt`) en alle apparaten tegelijk bijgewerkt (MAJOR, 4.0.0), met risico voor transacties en synchronisatie. Kan later alsnog, alleen in stappen en met een plan dat Geert eerst goedkeurt.

### D37 – Instellingen als eigen scherm, via het tandwiel (30 okt 2026, 3.20.0, vult D25 aan)
- **Besluit:** Instellingen is geen blad meer maar een scherm met route `#instellingen`, in kaarten: links Weergave, Portefeuilles, Beveiliging en Koersdata; rechts Synchronisatie, Importeren en back-up en Gevarenzone (twee kolommen vanaf 1000 px, daaronder één kolom). Het tandwiel bovenin opent het; er komt **geen** vierde tabblad in de onderbalk of zijbalk (D25 blijft: drie hoofdtabbladen). De terugknop gaat naar het scherm waar je vandaan kwam (`setFrom`). Vervolgstappen (koppelcode, wachtwoord, portefeuille) blijven bladen die terugkeren naar het scherm. De +knop is op dit scherm verborgen.
- **Waarom:** Geert vond het aparte scherm in Vaste Lasten overzichtelijker; het lange blad was veel scrollen en op de laptop te smal.
- **Let op:** het scherm wordt alleen opnieuw opgebouwd via `openSettings()` (of `lastView=null`); een gewone `render()` (bijv. na een koersupdate) laat het staan, anders verdwijnt wat je half hebt ingevuld.
- **Niet gekozen:** een vierde tabblad Instellingen (optie 1); Geert koos het tandwiel.

### D38 – Telefoonlijst Bezittingen: 1u, 24u, 7d en 30d (3 nov 2026, 3.20.2)
- **Besluit:** onder elke munt in de lijst Bezittingen op de telefoon staan vier percentages op één regel: 1u, 24u, 7d en 30d (`.mkt-chg`, raster van vier kolommen op inhoudsbreedte, zonder inspringing). Onder 360 px twee regels van twee.
- **Waarom:** Geert wilde de korte termijn ook op de telefoon zien. 1 uur komt gratis mee in de bestaande koersaanvraag.
- **Niet gekozen:** 4 uur erbij (vijf past niet op één regel, en 4u kost per munt een extra CoinGecko-verzoek, D22); vijf waarden over twee regels (lijst wordt langer); de telefoonregel laten volgen wat bij "Kolommen aanpassen" aanstaat (kan later alsnog).

### D39 – Bovenbalk: 14 px ruimte in plaats van 40 punten extra (4 nov 2026, 3.20.3, vervangt D8 op telefoon en tablet)
- **Besluit:** onder 1000 px geen `--top-extra` meer boven de app; de vaste bovenbalk (`.top`, sticky sinds 3.20.1) heeft `padding-top:14px`, zoals Vaste Lasten. De effen statusbalk uit D8 blijft.
- **Waarom:** Geert vond de balk te laag staan vergeleken met Vaste Lasten. Omdat de balk nu vast staat met een effen achtergrond, valt de iOS-vervaging alleen nog over de lege bovenkant van de balk.
- **Status:** nog niet door Geert bevestigd op de iPhone. Valt de vervaging toch over de knoppen: maak de `padding-top` van `.top` groter.

### D41 – Marktsentiment van alternative.me op het Overzicht (5 nov 2026, 3.22.0, wens W24)
- **Besluit:** een blok Marktsentiment in de rechterkolom van het Overzicht (op de telefoon onder de grafiek): de angst- en hebzuchtmeter van alternative.me (0–100) met de stand van gisteren en vorige week. `https://api.alternative.me` staat in `connect-src`. Ophalen hooguit één keer per uur; mislukt het en is er niets bewaard, dan verschijnt het blok niet. Staat standaard aan; uit te zetten per apparaat in Instellingen › Weergave (`settings.fng`), dan maakt de app geen verbinding met alternative.me. Labels in het Nederlands (Extreme angst, Angst, Neutraal, Hebzucht, Extreme hebzucht); de tekst uit de dienst komt nooit rechtstreeks in de HTML.
- **Waarom:** Geert wilde de stemming in de markt zien. De dienst is gratis, zonder account of sleutel, en de gegevens zijn openbaar.
- **Niet gekozen:** een grafiek van de meter over langere tijd (kan later); de meter gebruiken als koop- of verkoopadvies (zie W46: geen voorspellingen); de keuze synchroniseren via `data.cfg` (privacy-keuze per apparaat).

### D40 – Zijbalk op de laptop inklapbaar (4 nov 2026, 3.21.0, vult D15 aan)
- **Besluit:** vanaf 1000 px staat naast de appnaam een knop (pijltje) die de zijbalk inklapt tot een strook van 72 px met het logo en de iconen van Overzicht, Transacties en Analyse (naam als tooltip). Muntenlijsten, kopjes en "Koersdata" verdwijnen ingeklapt. "Update beschikbaar" blijft zichtbaar als kleine knop. De keuze staat in `settings.sideMin` (per apparaat).
- **Waarom:** Geert wilde meer ruimte voor grafieken en tabellen op de laptop; met de extra breedte verbergt `fitTables()` minder kolommen.
- **Niet gekozen:** de zijbalk helemaal verbergen (dan moet de navigatie ergens anders komen); munticonen in de smalle strook (te veel iconen zonder naam); de keuze synchroniseren via `data.cfg` (op een kleine laptop wil je misschien iets anders dan op een groot scherm).

### D42 – iPad rechtop krijgt de laptopopbouw met zijbalk (5 nov 2026, 3.23.0, vervangt de tabletregel uit D15 voor hoge schermen)
- **Besluit:** een scherm van 700–999 px breed en minstens 700 px hoog (iPad rechtop) krijgt dezelfde opbouw als een kleine laptop (1000–1399 px): zijbalk, geen tabbalk, tabel Bezittingen. Daar is de zijbalk 232 px (laptop 264 px), de zijmarge 20 px, en staan de blokken van Analyse onder elkaar. De zijbalk is in te klappen (D40). De tabletopbouw uit D15 (telefoonopbouw, maar breder) geldt alleen nog voor lage schermen van 700–999 px, zoals een liggende iPhone.
- **Waarom:** Geert wilde op de iPad een opbouw die meer op de laptop lijkt. Laptop en iPhone blijven zoals ze waren.
- **Hoe:** in `index.html` zijn de mediaregels `(min-width:1000px)` uitgebreid met `(min-width:700px) and (min-height:700px)`, en `(max-width:999px)` beperkt tot `(max-width:699px), (max-width:999px) and (max-height:699px)`. Een nieuwe regel voor "laptop" of "telefoon en tablet" moet dezelfde vorm krijgen.
- **Niet gekozen:** herkennen of het een iPad is via JavaScript (werkt niet in CSS en is onbetrouwbaar sinds iPadOS zich als Mac voordoet); de zijbalk standaard ingeklapt op de iPad (Geert vroeg om een zijbalk zoals op de laptop).

### D43 – iPad rechtop: tabbladen bovenaan in plaats van een zijbalk (5 nov 2026, 3.23.1, vervangt D42)
- **Besluit:** op een scherm van 700–999 px breed en minstens 700 px hoog staat bovenaan de appnaam met versienummer en rechts de knoppen (synchroniseren, oogje, slotje, tandwiel, + Transactie). Daaronder staan Overzicht, Transacties en Analyse als tabbladen in een rij, met een lijn onder het actieve tabblad. De inhoud is die van de kleine laptop (D15), over de volle breedte. Op de munt-pagina en Instellingen staan de terugknop en de titel onder de tabbladen; op de andere schermen is de titel alleen voor schermlezers (de tabbladen tonen al waar je bent). Geen tabbalk onderin, geen muntenlijst.
- **Waarom:** Geert vond de zijbalk uit 3.23.0 toch niet goed en wees Vaste Lasten op de iPad aan als voorbeeld.
- **Hoe:** `#side`, `#app`, `.top` en `.d-top` krijgen `display:contents`, zodat `.brand`, `#side>nav`, `.tb-act`, `.tb-title` en `#view` in één raster (`.shell`) staan. De mediaregels uit D42 blijven: "laptop" = `(min-width:1000px), (min-width:700px) and (min-height:700px)`.
- **Niet gekozen:** Instellingen als vierde tabblad zoals in Vaste Lasten (D37: het tandwiel opent Instellingen); dezelfde opbouw voor de iPad liggend (die is niet te onderscheiden van een kleine laptop en houdt de zijbalk).

### D44 – Geen 40 punten extra bovenin; zijbalk tot de bovenrand (5 nov 2026, 3.23.2, vervangt D8 helemaal)
- **Besluit:** `:root.ios-standalone{--top-extra:40px}` is weg; `--top-extra` is overal 0. Vanaf 1000 px (laptop, iPad liggend) heeft `body` geen ruimte bovenin: de zijbalk loopt door tot de bovenrand (veilige ruimte als extra padding in `#side`) en de inhoud begint onder de statusbalk (`#app{padding-top:env(safe-area-inset-top)}`). De iPad rechtop begint 14 px onder de statusbalk (D43), zoals de iPhone (D39).
- **Waarom:** op de iPad liggend stond een lege band van zo'n 50 punten boven de app, met de zijbalk pas daaronder; Geert vond dat niet mooi samen met de statusbalk.
- **Let op:** valt de iOS-vervaging op de iPad toch over de knoppen, maak dan `#app{padding-top}` vanaf 1000 px groter (bijv. `calc(env(safe-area-inset-top) + 10px)`), niet `--top-extra`.

### D45 – Koersupdate gaat voor; geen verzoeken die niets toevoegen (9 nov 2026, 3.23.3, vult D12 aan)
- **Besluit:** achtergrondverzoeken (`cg(path,true)`: kolom 4 uur, koersarchief, risico) wachten in `cgGo()` zolang er een gewoon verzoek loopt of wacht, en nemen alleen een verzoek uit de emmer als er een klaarligt (geen schuld). De portfoliografiek (`portfolioSeries`) haalt geen grafiek op voor munten die je in de hele periode niet had. `collectHistory()` slaat een munt over als het archief al tot gisteren loopt (of, bij een verkochte munt, tot de dag van de laatste transactie), en haalt anders alleen 2, 7 of 30 dagen op.
- **Waarom:** Geert merkte dat koersen steeds langer duurden. Achtergrondwerk dat al in de rij stond, ging vóór de koersupdate, en het aantal verzoeken groeide met elke munt, ook verkochte.
- **Let op:** CoinGecko telt verzoeken, niet de hoeveelheid gegevens. "Alleen ophalen sinds de laatste keer" scheelt dus geen verzoeken; minder munten opvragen wel.
- **Niet gekozen:** koersen elk uur ophalen terwijl de app dicht is. In de app kan dat niet (iOS laat web-apps niets op de achtergrond doen). Wel mogelijk via een GitHub-taak in de data-repository, maar dan staat de muntenlijst onversleuteld, is een Demo-sleutel als geheim nodig en loopt GitHub vaak achter op het schema. Eerst kijken of 3.23.3 genoeg is.

### D46 – Laptop: knoppen in de zijbalk, Instellingen als vierde knop en in onderdelen (9 nov 2026, 3.24.0, vervangt D37 voor laptop en iPad)
- **Besluit:**
  - **Zijbalk (vanaf 1000 px):** onder de appnaam en het versienummer de synchronisatiestatus, daaronder + Transactie, het oogje en het slotje (`.side-act`). Rechtsboven (`.d-top .tb-act`) staan op de laptop geen knoppen meer. Ingeklapt (D40) staan ze als iconen onder elkaar.
  - **Instellingen** is een vierde knop in de zijbalk (laptop, iPad liggend) en een vierde tabblad op de iPad rechtop (D43). Daar geen tandwiel meer en geen terugknop. Op de iPad rechtop blijven synchronisatie, oogje, slotje en + Transactie rechtsboven. De telefoon blijft zoals hij was: tandwiel, terugknop, drie tabbladen onderin.
  - **Instellingen in onderdelen** (vanaf 700 px breed en hoog): links een lijst met Synchronisatie, Weergave, Portefeuilles, Beveiliging, Koersdata en markt, Gegevens en Over de app, met de stand in het kort; rechts alleen de blokken van het gekozen onderdeel, naast elkaar als er ruimte is. Gekozen onderdeel in `settings.setSec` (per apparaat). Op de telefoon staan alle blokken onder elkaar.
  - Op het scherm Instellingen toont de zijbalk geen muntenlijst.
- **Waarom:** Geert wilde de laptop zoals Vaste Lasten (screenshot): knoppen links, Instellingen als eigen knop, en een scherm met een lijst en de blokken ernaast.
- **Hoe:** alle onderdelen staan altijd in de HTML; wisselen gebeurt met de klasse `.set-pane.on`, zonder opnieuw opbouwen, zodat ingevulde velden blijven staan.
- **Niet gekozen:** een eigen adres per onderdeel (`#instellingen/sync`); het tandwiel naast de knop Instellingen laten staan (dubbel); Instellingen als vierde tabblad op de telefoon (D25: drie tabbladen onderin).

### D47 – Synchronisatie, oogje en slotje terug rechtsboven (9 nov 2026, 3.24.1, vervangt deels D46)
- **Besluit:** op de laptop staan de synchronisatiestatus, het oogje en het slotje weer rechtsboven in `.d-top .tb-act`. In de zijbalk staan alleen + Transactie (`.side-act`) en de navigatie met Instellingen als vierde knop. Het scherm Instellingen in onderdelen uit D46 blijft. `.d-top .tb-act .btn-add` is vanaf 1000 px verborgen, omdat + Transactie in de zijbalk staat. iPad rechtop en telefoon ongewijzigd.
- **Waarom:** Geert vond de zijbalk met alle knoppen onrustig.
- **Niet gekozen:** + Transactie ook terug naar rechtsboven (Geert noemde alleen synchronisatie, oogje en slotje; kan eenvoudig alsnog).

### D48 – In de zijbalk schuift alleen de muntenlijst (9 nov 2026, 3.24.2)
- **Besluit:** in `renderSide()` staan cash, bezittingen, gesloten posities, volglijst en de voetregel in `.side-scroll` (eigen schuifbalk, minimaal 120 px hoog). Appnaam, versienummer, + Transactie en de navigatie staan daarboven en schuiven niet mee.
- **Waarom:** op Windows neemt de schuifbalk ruimte in. Op schermen met een lange muntenlijst (Transacties, Analyse, munt-pagina) werd de zijbalk daardoor smaller, waardoor de inklapknop op een eigen regel kwam en het versienummer versprong.
- **Niet gekozen:** de schuifbalk onzichtbaar maken (dan zie je niet dat de lijst langer is); altijd ruimte reserveren voor een schuifbalk (dan past de bovenste regel ook op het Overzicht niet meer).
- **Test:** `tests/specs/zijbalk.spec.mjs` draait Chromium zonder `--hide-scrollbars`, zodat de schuifbalk ruimte inneemt zoals op Windows.

### D49 – 1U/4U/24U: geïnvesteerd telt mee in de schaal als dat kan (10 nov 2026, 3.24.3, vult D11 aan)
- **Besluit:** `paintPf()` neemt de lijn Geïnvesteerd mee in de y-as, ook bij 1U, 4U en 24U, zolang de as daardoor hooguit 3× zo hoog wordt als de waarde alleen nodig heeft. Anders blijft de schaal op de waardelijn (D11).
- **Waarom:** na een aankoop van € 100 sprong geïnvesteerd naar € 450, terwijl de as tot ± € 396 liep; de lijn viel buiten de grafiek (screenshot van Geert).
- **Niet gekozen:** geïnvesteerd altijd meenemen (dan is een uurbeweging van een paar euro weer een platte lijn); alleen het laatste punt meenemen (geeft een willekeurige schaal).

### D50 – Afstand tot break-even (10 nov 2026, 3.25.0, wens W45)
- **Besluit:** `beNeed(c)` = geïnvesteerd / waarde − 1, alleen bij verlies. Op de munt-pagina een regel onder het resultaat (`.be-note`) met het percentage en de break-evenkoers (geïnvesteerd / aantal, dus inclusief kosten). Daarnaast kolom `be` "Tot break-even" in `HCOLS`, standaard uit (`off:true`) en met de laagste prioriteit (`p:13`).
- **Waarom:** na −50% is +100% nodig; dat is niet intuïtief.
- **Niet gekozen:** de kolom standaard aan (dan past de tabel op 1440 px niet meer zonder kolommen te verbergen, D24); de regel ook in de telefoonlijst (te vol).

### D51 – Bijdrage per munt per kalenderperiode (10 nov 2026, 3.25.0, wens W17)
- **Besluit:** blok "Bijdrage per munt" in Analyse › Rendement (`ctbCard()`). Bijdrage = (waarde − kostprijs + gerealiseerd) aan het eind min hetzelfde aan het begin, per munt uit `coinStates()` (`coinContrib(from,to)`). Periodes: Maand, Kwartaal, Jaar (kalenderperiodes, bladeren met ‹ ›) en Alles. Keuze in `settings.ctbU` en `settings.ctbAt` (per apparaat).
- **Waarom:** Geert wilde zien welke munt zijn resultaat maakte. Kalenderperiodes sluiten aan bij de rendementskalender (D27).
- **Niet gekozen:** voortschrijdende periodes (laatste 30 dagen); dan kun je niet terugbladeren naar een bepaalde maand.
- **Let op:** "Samen" kan een cent afwijken van Beste en slechtste munt (afronding in FIFO); de test staat 2 cent toe.

### D52 – Meebewegen met bitcoin: bèta en samenhang (10 nov 2026, 3.25.0, wens W44)
- **Besluit:** blok "Meebewegen met bitcoin" in Analyse › Vergelijken (`betaCard()`), onder Risico. Per munt en voor "je crypto samen" (`pfRiskSeries`, huidige verdeling) de bèta t.o.v. bitcoin uit dagrendementen van het afgelopen jaar (`btcBeta`), getoond als "als bitcoin −10%" en de correlatie in woorden (sterk ≥ 0,8, matig ≥ 0,5, zwak ≥ 0,2, anders bijna geen). Minimaal 30 dagen. Gebruikt dezelfde koersen als Risico (`dailySeries`, `riskLoad`), dus geen extra verzoeken behalve bitcoin zelf.
- **Waarom:** laat zien of munten echt spreiding geven.
- **Niet gekozen:** getallen als "bèta 0,86" of "correlatie 0,72" (vakjargon); een eigen periodekeuze.

### D53 – Munten vergelijken in één grafiek (10 nov 2026, 3.25.0, wens W27)
- **Besluit:** blok "Munten vergelijken" in Analyse › Vergelijken (`cmpCard()`). Drie keuzelijsten (derde mag leeg) met bitcoin, ethereum, je eigen munten en de volglijst (`cmpOpts()`); periode 1M, 3M of 1J. Alle lijnen beginnen op 0% vanaf het laatste beginpunt van de gekozen reeksen. Lijnen hebben verschillende kleuren (`PAL`) én streepjes (`CMP_DASH`), zodat kleur niet het enige verschil is. Keuze in `settings.cmpIds`, `settings.cmpR` (per apparaat). Mislukt ophalen: niet vaker dan eens per minuut opnieuw (`cmpTried`).
- **Waarom:** Geert wilde zien welke munt het beste liep, ook munten die hij niet heeft.
- **Niet gekozen:** een zoekveld voor elke munt op CoinGecko (dubbel met de volglijst); muis/vinger-uitlezing zoals de portfoliografiek (kan later).

### D54 – Overzicht zelf indelen, per apparaat (10 nov 2026, 3.25.0, wens W34)
- **Besluit:** `HOME_BLOCKS` met twee groepen: bij de grafiek (`side`: Verdeling, Cash, Doelen, Marktsentiment, Cijfers) en lijsten (`main`: Bezittingen, Gesloten posities, Volglijst). Volgorde en verborgen blokken in `settings.home = {order, hide}`; geen `home` = standaard. Blad "Overzicht indelen" (`openHomeBlocks`, zelfde opbouw als Kolommen aanpassen, D20) via een knop onderaan het Overzicht en in Instellingen › Weergave. Marktsentiment aan/uit is `settings.fng` (D41), dus geen dubbele instelling. Zijn alle blokken bij de grafiek uit, dan krijgt `.home-grid` de klasse `.no-side` en neemt de grafiek de volle breedte.
- **Waarom:** de wens zegt "per apparaat"; op de telefoon wil je misschien minder dan op de laptop.
- **Niet gekozen:** synchroniseren via `data.cfg`; de grafiek of "Sinds je vorige bezoek" verplaatsbaar maken; slepen (zie D20).

### D55 – Passkey hergebruiken na opnieuw installeren (10 nov 2026, 3.26.0)
- **Besluit:** passkeys gebruiken een vast PRF-invoergeheim `PK_SALT` (`cpt-passkey-prf-v2`) in plaats van een willekeurig geheim per passkey. `reusePasskey()` vraagt een passkey zonder `allowCredentials` (iOS toont de opgeslagen "Crypto Portfolio"-passkeys) en versleutelt daarmee de datasleutel van dit apparaat. Na het instellen van de vergrendeling opent `pkSheet()` met "Bestaande passkey gebruiken" en "Nieuwe passkey maken"; in Instellingen › Beveiliging staan beide knoppen. Een passkey die al in `lockCfg.pks` staat, wordt geweigerd.
- **Waarom:** bij het verwijderen van de app van het beginscherm wist iOS `cpt.lock`, en daarmee het willekeurige geheim. De passkey zelf stond nog in de iCloud-sleutelhanger, maar was niet meer te gebruiken; Geert moest bij elke herinstallatie (bijv. voor een nieuw icoon) een nieuwe maken.
- **Veiligheid:** het PRF-geheim blijft per passkey uniek en alleen te krijgen met Face ID/Touch ID; het invoergeheim hoeft niet geheim te zijn. Oudere koppelingen met een eigen geheim blijven werken (het geheim staat per passkey in `lockCfg.pks[].salt`).
- **Niet gekozen:** een vaste `user.id`, zodat een nieuwe passkey de oude in het wachtwoordbeheer vervangt. Dan verdwijnt de oude passkey ook op andere apparaten (iCloud) en werkt ontgrendelen daar niet meer tot je hem opnieuw koppelt. Overbodige passkeys verwijdert Geert zelf.

### D56 – PBKDF2 600.000 rondes, gelijk aan de andere apps (10 nov 2026, 4.0.0, vervangt het aantal rondes in D2)
- **Besluit:** nieuw versleutelde objecten (GitHub-bestand, koppelcode, wachtwoord van de app-vergrendeling) gebruiken 600.000 PBKDF2-rondes (`KDF_IT`) en bewaren dat aantal als `it` in het object. Zonder `it` is een object van vóór 4.0.0 en geldt 250.000 (`KDF_IT_OLD`).
- **Waarom:** Geert wil al zijn apps uniform en op hetzelfde beveiligingsniveau. De template-apps (Energieverbruik, Games Backlog, MW4 Camo Tracker) gebruiken 600.000 (OWASP 2023+), Vaste Lasten ook voor nieuwe wachtwoorden.
- **Gevolg:** MAJOR-versie. Een apparaat met een oudere versie kan een bestand met 600.000 rondes niet openen en meldt dat het wachtwoord niet klopt; de sync stopt dan vóór het samenvoegen, dus er gaat niets verloren. Bijwerken lost het op.
- **Niet gekozen:** 250.000 houden (ongelijk aan de andere apps), of pas omzetten na een wachtwoordwijziging zoals in Vaste Lasten. Cryptotracker versleutelt bij elke sync opnieuw met een nieuwe salt, dus een apart moment om om te zetten is er niet.



### D57 – PWA-Core als gedeelde opslag-/syncbasis en B07 vervangen (16 nov 2026, 4.0.3)
- **Besluit:** Cryptotracker gebruikt PWA-Core v1.1.0 als gedeelde basis voor kluis, opslagwachtrij, synchronisatie, versleuteling en sessievergrendeling. De Cryptotracker-adapter en `merge()` blijven verantwoordelijk voor het app-eigen datamodel en de betekenis van transacties, portefeuilles, koershistorie en verwijderingen.
- **Samenvoegen:** bij verschillende `mod`-tijdstippen wint de nieuwste wijziging. Bij gelijke tijdstippen is de uitkomst deterministisch; verwijderingen winnen. Verschillende `cfg`-velden worden bij gelijke tijdstippen samengevoegd; bij een botsing op hetzelfde veld geldt een vaste tie-breaker.
- **Veiligheidsgrens:** Web Locks coördineren sessies binnen dezelfde lokale opslagcontext. Apparaten en iOS-opslagcontainers hoeven geen lock te delen. Gelijktijdige remote writes worden beschermd door de GitHub Contents-SHA; bij een conflict leest Core opnieuw, voegt samen en probeert opnieuw.
- **B07:** de eis dat een geïnstalleerde iOS-PWA en een Safari-tab één Web Lock delen vervalt als migratiegate. De gedeeltelijke iPhone-waarneming blijft historisch vastgelegd, niet als PASS. De vervangende S01–S07-tests toetsen remote concurrency, merge-integriteit, tombstones, offline herstel en opslagfouten.
- **Waarom:** de juiste garantie is dat wijzigingen tussen onafhankelijke apparaten behouden blijven, niet dat twee verschillende lokale opslagcontainers dezelfde browserlock gebruiken.
- **Niet gekozen:** één gedeelde lock afdwingen tussen Safari en de Home Screen-PWA; dat is geen betrouwbare of noodzakelijke synchronisatiegarantie.


### D58 – PWA-Core v1.2.1 en compacte WebAuthn-identificaties (17 nov 2026, 4.0.4)
- **Besluit:** Cryptotracker gebruikt PWA-Core v1.2.1. Nieuwe passkeys gebruiken de compacte, app- en functiegebonden WebAuthn userHandle met scope `vault`.
- **Compatibiliteit:** bestaande passkeys met de legacy `cpt:`-userHandle blijven herkenbaar en herbruikbaar. De PRF-invoer, HKDF-context, credential-ID en verpakte datasleutel worden niet gewijzigd.
- **Koppelen:** de bestaande handmatige koppelcode blijft gehandhaafd (D13). De generieke Core QR-overdrachtsmodule wordt alleen meegeleverd als onderdeel van de gedeelde Core-release; er komt geen QR-scherm in Cryptotracker.
- **Waarom:** uniforme Core-beveiliging en toekomstbestendige WebAuthn-identificaties, zonder bestaande passkeys of de afgesproken koppelervaring te breken.


### D59 – Migratie-readback en expliciete legacy-opruiming (18 nov 2026, 4.0.5)
- **Besluit:** een legacy-migratie is pas geverifieerd als zowel de Core-payload als de versleutelde apparaatinstellingen na opslag teruggelezen en exact vergeleken zijn, en de opslagwachtrij bevestigd is. Oude plaintext-opslag mag daarna alleen via een afzonderlijke, expliciet bevestigde gebruikersactie worden verwijderd.
- **Toegestane opruiming:** uitsluitend `cpt.data`, `cpt.settings`, `cpt.prices` en `cpt.charts`, alleen op het apparaat waarop de migratie is geverifieerd.
- **Behouden:** `cpt.lock`, `cpt.vault`, `cpt.vcharts` en alle Core-sleutels (`cpt:vault`, `cpt:device`, `cpt:sync`, `cpt:device-id`, `cpt:charts`).
- **Waarom:** eerst aantonen dat data en secrets in de nieuwe kluis staan; herstelmogelijkheden niet onnodig verwijderen; nooit stilzwijgend gebruikersdata wissen.
- **Niet gekozen:** automatische cleanup tijdens migratie of brede verwijdering op basis van prefix.

### D60 – PWA-Core v1.2.2 voor correcte herleving van vaste-ID-records (18 nov 2026, 4.0.5)
- **Besluit:** Cryptotracker pinnt PWA-Core v1.2.2. Een record met een bestaande verwijdermarkering mag alleen terugkomen als `updatedAt` aantoonbaar nieuwer is dan de verwijdering; gelijke of ontbrekende tijdstempels blijven fail-closed.
- **Waarom:** Cryptotracker gebruikt vaste IDs voor sommige gegevens. Een nieuw aangemaakt record mag na synchronisatie niet onbedoeld door een oude verwijdermarkering verdwijnen, terwijl oude/offline kopieën een verwijdering ook niet mogen terugdraaien.
- **Niet gekozen:** een app-specifieke kopie of workaround; de correctie hoort in de gedeelde Core.


### D61 – Gedeelde Core-apparaatkoppeling (18 november 2026)
- **Besluit:** Cryptotracker gebruikt PWA-Core v1.3.0-protocol `PWA-CORE-PAIR-2` voor handmatige koppelcodes. De versleutelde envelop bevat uitsluitend owner, repo, branch, path en token.
- **Gevolg:** het kluiswachtwoord wordt op het nieuwe apparaat afzonderlijk ingevoerd; de CoinGecko-sleutel en overige appgegevens komen via de bestaande versleutelde synchronisatie.
- **Waarom:** één gedeeld protocol voorkomt afwijkende cryptografie en beperkt de overdracht tot de minimale GitHub Sync-configuratie.

### D62 – Documenten naar verleden, heden en toekomst (20 november 2026)
- **Besluit:** heden: `README.md` met het blok "Stand" en `ARCHITECTUUR.md` (opbouw van de code). Toekomst: `ROADMAP.md`, de enige takenlijst met vaste W-nummers: open punten, praktijktests en wensen (vervangt `WISHLIST.md` en de open punten uit `NOTES.md`; W48 viel af doordat de migratie en opruiming op 20 november in de praktijktest zijn bevestigd). Verleden: `CHANGELOG.md` (wat) en `DECISIONS.md` (waarom). `NOTES.md` vervalt: de werkwijze staat in `CLAUDE.md`, de vaste testuitkomsten in `tests/README.md`, en er is geen sessielog meer. Een wijziging alleen aan de documenten krijgt geen nieuwe appversie. Vervangt het deel van D-besluiten dat naar NOTES §1, §3 en §4 verwijst.
- **Waarom:** NOTES herhaalde de changelog (sessielog), de werkafspraken (§1) en de wishlist-stand, en liep daardoor uit de pas. Dezelfde indeling geldt voor al Geerts projecten.

### D63 – Map backup/ opgeruimd (20 november 2026)
- **Besluit:** de codekopieën in `backup/` (58 bestanden) zijn verwijderd. De regel uit het migratieplan om vóór elke wijziging een kopie te maken gold voor de overstap naar PWA-Core, en die is klaar; Git bewaart elke eerdere versie. `_config.yml` sluit `backup/` nog uit van GitHub Pages.


### D64 – Wijzigingen via een pull request, pas na akkoord naar `main` (20 november 2026, vervangt D35)
- **Besluit:** Claude zet elke wijziging op een eigen branch (`claude/...`) en biedt die aan als pull request. Eerst draaien de tests lokaal (Playwright en html-validate), daarna op GitHub (Actions) voor de pull request. Mergen, een versie uitbrengen (`tools/release.py`) en publiceren gebeuren pas na een afzonderlijk, expliciet akkoord van Geert. Dit is de werkwijze uit `CLAUDE.md`; de projectinstructies in claude.ai zijn erop aangepast.
- **Waarom:** Geert wil eerst zien dat de tests slagen voordat een wijziging op `main` komt en live staat. Sinds de overstap naar PWA-Core werkte het in de praktijk al zo, maar D35 was nooit vervangen.
- **Afweging:** per wijziging een extra stap (akkoord geven en mergen).
- **Niet gekozen:** rechtstreeks naar `main` pushen (D35).

### D65 – Instellingen als vierde tabblad onderin op de telefoon (22 november 2026, vervangt D25/D37/D46 voor de telefoon)
- **Besluit:** de tabbalk onderin (telefoon en liggende telefoon) heeft vier tabbladen: Overzicht, Transacties, Analyse en Instellingen (tandwiel). Het actieve tabblad krijgt de accentkleur. Het tandwiel bovenin en de terugknop op het scherm Instellingen zijn weg, op alle formaten: op laptop en iPad staat Instellingen al in de navigatie (D46).
- **Waarom:** Geert wil de opbouw gelijk aan zijn andere apps (Vaste Lasten, Energieverbruik), die Instellingen als laatste tabblad onderin hebben, met het actieve tabblad in de accentkleur.
- **Niet gekozen:** het tandwiel bovenin laten staan naast het tabblad (dubbel); de terugknop houden (een tabblad heeft die niet nodig; de terugknop van de browser of het veegebaar werkt nog wel).

### D66 – Schil gelijk aan PWA-Core: kopbalk, navigatie en werkvlak (22 november 2026, vervangt de indeling uit D40, D43, D46–D48 en 4.0.7)
- **Besluit:** kopbalk, navigatie en werkvlak gebruiken dezelfde maten als `css/base.css` van PWA-Core, zoals Energieverbruik, Games Backlog en MW4.
  - **Telefoon (ook liggend):** kopbalk 61 px met icoon 36 px, appnaam 1,2rem vet en versienummer 0,7rem; knoppen rechts als ronde knoppen van 44 px zonder rand, iconen 22 px. Tabbalk onderin 58 px, iconen 24 px, labels 0,7rem; actief in de accentkleur. Werkvlak max. 720 px met 16 px marge.
  - **iPad rechtop:** dezelfde kopbalk (max. 960 px), daaronder de tabbladen gecentreerd in een rij; actief tabblad als gekleurde pil. Grafiekblok met kop links, zodat de knoppen niet over "Totale waarde" vallen.
  - **Laptop en iPad liggend:** vaste zijbalk links (236 px, ingeklapt 68 px) met icoon, naam en versie bovenin en Overzicht, Transacties, Analyse en Instellingen; kopbalk rechts daarvan met de schermtitel (1,25rem vet), synchronisatie, oogje, slotje en + Transactie.
  - Lichte thema's: het actieve menu-item in de zijbalk en op de iPad heeft donkere tekst met een gekleurd icoon (contrast WCAG AA).
- **Waarom:** Geert vond Crypto Portfolio na 4.0.7 en 4.1.0 nog niet gelijk aan zijn andere apps (uitlijning, positie, lettertype en grootte). Op de iPad stond de appnaam dubbel en plakte de inhoud tegen de rand.
- **Niet gekozen:** `css/base.css` van PWA-Core echt laden (die zet ook knoppen, formulieren en kaarten anders en zou de hele app raken); de muntenlijsten terug in de zijbalk (de andere apps hebben die niet; ze waren sinds 4.0.7 al verborgen).
- **Nog open:** op telefoon en iPad staat de naam van de munt niet in beeld op de munt-pagina (alleen het tickericoon), net als sinds 4.0.7.

### D67 – Kopbalk en navigatie uit PWA-Core zelf: base.css en nav.js laden in plaats van namaken (22 november 2026, vervangt D66 en het deel "geen UI" uit het migratieplan)
- **Besluit:** Crypto Portfolio laadt `css/base.css` van PWA-Core (als cascadelaag `core`) en tekent de navigatie met `createNav()` uit `js/core/nav.js`, net als Energieverbruik, Games Backlog en MW4. De opbouw volgt die van Core: `#screen-app`, `header.app-header`, `nav.app-nav`, `main.app-main`. De eigen nagemaakte schil uit D66 is weg. Eigen app-regels gelden niet in de kopbalk en navigatie (`all:revert-layer`), en Core-regels gelden niet in de inhoud (laag `inhoud` met `all:revert`), zodat de schermen zelf pixelgelijk bleven.
- **Waarom:** de migratie naar PWA-Core (4.0.x) nam bewust alleen de gegevenskant over ("geen volledige herbouw van de gebruikersinterface"). `css/base.css` en `js/core/nav.js` stonden wel in de app en werden gecontroleerd, maar werden niet gebruikt. Daardoor liep de lay-out uit de pas met de andere apps, en ook pogingen om die na te maken (4.0.7, 4.2.0) bleven een kopie die bij elke Core-update opnieuw zou afwijken. Geert: "de beste oplossing is de juiste oplossing".
- **Gevolg:** een wijziging aan de schil in PWA-Core komt bij de volgende Core-update ook in Crypto Portfolio. De inklapstand van de zijbalk staat nu in `cpt:nav-collapsed` (zoals de andere apps), niet meer in `settings.sideMin`; de muntenlijsten in de zijbalk zijn weg (waren sinds 4.0.7 al verborgen). In de test-webserver (`tests/serve.mjs`) krijgt `.css` het juiste type.
- **Niet gekozen:** `css/base.css` zonder laag laden (dan veranderen knoppen, keuzelijsten en kopjes in de hele app); de shell-module (`js/core/shell.js`) gebruiken (die regelt ook vergrendelen, instellingen en schermen; dat is een volledige herbouw); een apart `shell.css` in PWA-Core (vereist een nieuwe Core-release en aanpassingen in alle apps, terwijl `base.css` met lagen al volstaat).



### D68 – Bitvavo-import verwijderd (23 november 2026)
- **Besluit:** de CSV-import uit Bitvavo en alle bijbehorende parser-, preview-, muntkoppel-, duplicate-detectie- en importcode zijn verwijderd. De app ondersteunt handmatige transactie-invoer en CSV-export; generieke broker/wallet-velden blijven.
- **Testen:** tests gebruiken synthetische transacties die rechtstreeks worden ingevoerd, zonder broker-exportfixture.
- **Waarom:** Geert heeft de Bitvavo-import en eventuele exchange-koppeling niet langer wenselijk geacht. Minder import-specifieke code en testcomplexiteit; geen exchange-specifieke functionaliteit in de app.
- **Behouden:** bestaande transacties en accountnamen (waaronder eventueel `Bitvavo`), handmatige administratie, back-up en herstel van appgegevens, en portefeuilleberekeningen.

### D69 – Gedeelde QR-koppeling met PWA-Core v1.4.0 (25 november 2026, 4.4.0; vervangt D13, het koppeldeel van D58 en D61)
- **Besluit:** Core-modus gebruikt `pairing-ui.js` voor het v3-protocol. Nieuwe apparaten kunnen via QR-fragment of tekstcode de bestaande versleutelde kluis ophalen. Oude v2-codes en handmatige GitHub-import blijven terugvalopties.
- **Waarom:** één koppelflow voor alle apps volgens de Core-besluiten D24/D25. De eigen app-adapter en bestaande kluis, passkeys en gegevens blijven behouden.
- **Risico:** de gebruiker accepteerde Core D25; v3 bevat de datasleutel en GitHub-token. De app toont de Core-waarschuwing en vraagt bevestiging. Een gekopieerde sleutel of token blijft ook na de geldigheid bruikbaar. Alleen gebruiken tussen eigen apparaten.
- **Niet gekozen:** een aanwezige lokale kluis door een link vervangen of app-specifieke cryptografie toevoegen. Legacy-modus blijft voor herstel/compatibiliteit beschikbaar.

### D70 – Betrouwbare waardering en koerskwaliteit (29 november 2026, W57)
- Ontbrekende koersen leiden tot onbekend rendement; bekende deelwaarden blijven herkenbaar. Koersen vanaf 15 minuten ouderdom zijn verouderd.
- Historische waarnemingen liggen op of vóór de peildatum, maximaal 36 uur terug; schattingen worden afzonderlijk aangemerkt. Ontbrekende BTC-referenties zijn onbekend, behalve waar de werkelijke BTC-transactiekoers zelf beschikbaar is.
- Technische regressie: commit 9a708d23e9f66096bbef5a6a9e05395fd1d33061, runs 46255952879 en 46255952839, 10 Node-tests en 167 browsertests geslaagd, 35 overgeslagen. Praktijkacceptatie blijft open.

### D71 – Financiële integriteit en FIFO per portefeuille (29 november 2026, W58; aanvulling D3/D6)
- Door gebruiker bevestigd: FIFO per afzonderlijke portefeuille; Alles samen telt de uitkomsten op. Wallets binnen een portefeuille delen FIFO. Werkelijke tijdstippen, vervolgens aanmaaktijd en ID bepalen de volgorde.
- Onvoldoende geregistreerd bezit of ongeldige verkoopkosten maken betrokken rendement onbekend; kasboekingen en brontransacties blijven ongewijzigd.
- Toekomstige transacties blijven zichtbaar maar worden vóór hun tijdstip niet meegerekend. Nieuwe verkoopkosten mogen niet negatief of hoger dan bruto-opbrengst zijn; netto nul is geldig.
- Historisch negatief walletbezit en ongeldige overboekingen worden gesignaleerd per portefeuille/wallet/munt; geen automatische reparatie.
- Implementatiecommit 452185046ef704252f46fab8603b6ed57a7bc5f0: runs 46282117378 en 46282117380 geslaagd. Uitgebreide referentietests op 538517baab7d35979b17fdc5fe809ab18d2f44e2: 21/21 in geïsoleerde uitvoering; CI op actuele head en fysieke acceptatie blijven vereist.

### D72 – Back-upvalidatie en privacy van exports (29 november 2026, W59)
- Handmatige JSON-import valideert transacties, verwijdermarkeringen, koershistorie en aanvullende lijsten vóór samenvoegen. Ongeldige bestanden worden integraal geweigerd; oudere eenvoudige exports zonder optionele velden blijven ondersteund. Geen automatische reparatie.
- JSON, CSV (alle en gefilterde transacties) en PDF blijven onversleutelde uitwisselingsformaten. De gebruikersactie vraagt expliciete bevestiging en annuleren voorkomt export. Geen wijziging van Core-kluis of bestandsformaat.
- CI op 3056b8e9b869324def3dfeff80b4c1a498d7b9fd geslaagd (46293007461, 46293007451). Aanvullende browserregressie en praktijkacceptatie blijven vereist.

### D73 – App-specifieke Core-payloadvalidatie (30 november 2026, EA-06)
- EA-06: PWA-Core v1.5.0 vastgepind op 25706c975e82766f9e91d6627a750aca8a125cde; opt-in payloadvalidator en versleutelde herstelkopie in Cryptotracker. Technische CI op 2a6afbeb05f91730756175e2994cf64ae412d776 geslaagd (46366055396, 46366055455). Fysieke gecombineerde acceptatie op iPhone/iPad/Windows blijft open; geen merge of publicatie.
- De validator deelt de bestaande financiële back-upregels via een pariteitstest; de regels zijn voorlopig op twee plaatsen aanwezig. Ongeldige lokale kluizen blijven gesloten; herstel exporteert uitsluitend de oorspronkelijke versleutelde envelope na wachtwoordcontrole. Geen automatische gegevensreparatie.

### D74 – Historische kasbasis en gegevenscontrole (30 november 2026, W58/W61)
- Implementatiekeuze ter beoordeling: bestaande kasmethodiek behouden; waarschuwen bij trades vóór eerste kasboeking. Geen automatische broncorrectie. Historische aansluiting bij wisseling van kasbasis is nog niet volledig bewezen.
- Gemengde maandinleg volgt dezelfde kasstroomregels als het portefeuilleoverzicht. Dubbele ID's worden vóór backupmerge afgewezen. Controle vraagt bevestigde synchronisatie of recente export.
- Broncommit 80f2368b1003b3a1a94b556d33949bd7dcac27ce; Tests 46401732371: 34/34 Node, 183 browsertests geslaagd, 43 overgeslagen; PWA-Core validation 46401732394 geslaagd. Browserprofielen zijn Chromium, geen fysieke Safari/Windows Hello-acceptatie.

## Overgang fase 2 (30 november 2026)

Technische fase-1-acceptatie op b60e800eb3e07567e8b53caeb014b0c6432e4a51 na akkoord met voortzetting; historische kasbasis overgedragen aan W62, fysieke acceptatie open. PR #88 blijft open, geen merge of publicatie. Zie docs/W62-MODULAR-CORE.md.

## W62 – Architectuurgrens fase 2 (30 november 2026)
Vier pure financiële modules achter klassieke adapters; Core-envelopecontrole blijft apart. Historische kasbasis blijft retrospectief met waarschuwing voor ontbrekende openingskas. FIFO-historie gebruikt voortaan dezelfde afrondingsgrens als actuele FIFO. Differentiële vergelijking met bevroren fase-1-code toegevoegd; verificatie op nieuwe head vereist. W51 één groene run, stabiliteit blijven volgen.

## Overgang fase 3 (30 november 2026)
Gebruiker accepteert fase 2 technisch op 64d2e5c1853ed1395a9368bff7e6450c0249e346; Tests 46415266915 (39 Node, 183 browser, 43 skipped), Core validation 46415266931 groen. Historische openingskas, W51-monitoring en fysieke acceptatie blijven open. W63.1 centrale app-tokens; geen Core-wijziging of merge/release.

### D75 – CI per ontwikkelbundel en fase (30 november 2026)
- **Besluit:** gebruiker akkoord met bundelen van samenhangende werkpakketten. Concept-PR: syntax en Node-unitchecks; ready_for_review of workflow_dispatch: volledige bestaande testset en Core-validatie. Geen browserinstallatie bij lichte checks. Risicovolle wijzigingen kunnen eerder volledige validatie vereisen.
- **Acceptatie:** de volledige jobs `tests` en `validate-core-pin` moeten daadwerkelijk uitgevoerd en geslaagd zijn op actuele head; skipped of alleen groene quick-job is onvoldoende. Geen merge/release zonder afzonderlijk akkoord. Na nieuwe commits volledige hervalidatie. Conceptstatus is geen veiligheidsbewijs.
- **Beperking:** main-pushcontrole blijft voorlopig als vangnet; documentatie kan met de bundel mee zonder aparte volledige run, maar een conceptcommit kan nog een korte check starten. Branchprotectie niet gewijzigd. Handmatige dispatch op featurebranch hangt af van beschikbaarheid op default branch; ready_for_review is de primaire route. Connector kan PR-runs controleren maar geen dispatch uitvoeren.

### D76 – Tussentijdse release 5.0.0 na fase 3 (30 november 2026)
- Gebruiker accepteert fase 3 op 8c2060643ec105e225dbfd3f182abdf86c662b1f; Tests 46505902546: 39/39 Node, 270 browser geslaagd, 44 skipped, geen failures/flaky; Core validation 46505902561 geslaagd. Gebruiker verklaart fysieke praktijkacceptatie over te slaan en de risico's te accepteren. Geen fysieke test als geslaagd registreren; eerder open W49/W55/EA-06 blijven niet uitgevoerd. Resterend risico: Safari en geïnstalleerde PWA, VoiceOver, fysieke layouts/zoom, bestaande kluis/passkeys/Windows Hello, offline/QR/sync op echte apparaten; historische openingskas en W51-monitoring blijven open.
- Gebruiker akkoord met voorbereiding tussentijdse v5.0.0 (fasen 0–3). MAJOR wegens omvang van vernieuwing, niet wegens een verplichte datamigratie. Opslagprefix, datapad, schema en bestaande passkeys blijven intact. Versie in app/config en cache aangepast volgens releaseprocedure; geen herinstallatie voorzien.
- Volledige CI op releasehead vereist, daarna afzonderlijk expliciet merge- en publicatieakkoord. Volgende fase op nieuwe branch vanaf gevalideerde main. Fase 4–7 mogelijke volgende minor-releases; geen automatische publicatie.

### D77 – Resultaatkleur na v5.0.0 (30 november 2026)
Gebruiker meldt verlies/winst minder duidelijk in Totale waarde. W68: kleur per segment boven/onder bestaande gestippelde referentie (links constante inleg tussen transacties), neutraal op gelijkstand en in privacy; bij een sprong in inleg volgt kleur het volgende interval. Legenda en slidertekst geven betekenis zonder kleur; geen financiële methoden gewijzigd. Afzonderlijke patch 5.0.1 vóór fase 4, volledige CI en afzonderlijk merge/publicatieakkoord vereist. v5.0.0 gemerged via PR #88 op ab318cd, gebruiker meldt publicatie gelukt.

### D77 vervolg – Eén waardelijn (30 november 2026)
Praktijkbevinding na 5.0.1: neutrale totale-waardelijn en legenda-item overbodig naast rood/groen. In normale modus uitsluitend niet-overlappende resultaatsegmenten, neutraal bij gelijkstand; in privacy uitsluitend de neutrale waardelijn. Referentie behouden, geen financiële wijziging. Patch 5.0.2, volledige CI en afzonderlijk akkoord vereist.

### D78 – Fase 4 rendementsbasis en gebundelde CI
- Gebruiker wil zo veel mogelijk uitwerken vóór een gerichte test. Werk op feature/phase-4-returns vanaf main 755451e; commits zonder PR totdat een samenhangende bundel klaar is, dan concept-PR voor syntax/Node, volledige CI bij faseacceptatie. Geen merge/release zonder afzonderlijk akkoord.
- XIRR: externe bruto storting/opname, zonder kasregistratie netto betaalde aankoop/verkoop inclusief kosten; per portefeuille bepaald. UTC-dagen ACT/365, één tekenwisseling vereist (conservatief bij meerdere mogelijke wortels), terminale waarde incl. cash waar geregistreerd. Geen correctie van transacties of fictieve openingskas.
- TWR: gekoppelde deelperioden met kasstroom aan einde interval, dagpunten en transactietijdstippen; expliciet benadering vanwege beschikbare koerswaarnemingen. Drawdown op die index, niet op ruwe portfoliowaarde; onbekende waarderingen blokkeren hele keten. Negatieve historische kas per portefeuille en ontbrekende openingskas blokkeren de nieuwe methoden. Historie >5000 dagen: TWR niet berekend. Bestaande % Totaal blijft ongerealiseerd resultaat, intern hernoemd.

### D78 vervolg – W20 vaste benchmark
- Sparen en inflatie als door gebruiker gekozen constante effectieve jaarrente, ACT/365 op UTC-dagen; dezelfde externe kasstromen als XIRR. Geen actuele CBS-inflatieclaim. Inflatiebenchmark is het nominale bedrag nodig voor koopkrachtbehoud, geen werkelijk beleggingsresultaat. Bij ongedekte opname geen fictieve lening. Pure module en referentiegevallen eerst, UI en validatie volgen in dezelfde fase.

- W20 UI: Analyse > Vergelijken, percentages leeg totdat de gebruiker ze kiest (−99,99 t/m 100), apparaatinstellingen via bestaande opslag, geen nieuwe gedeelde financiële velden. Vergelijking deelt de gecontroleerde kasbasis met XIRR en vermijdt onnodige TWR-dagberekening. Privacy verbergt invoer en resultaten. Browservalidatie nog open.

- W21/W5/W40: koersdrawdown per munt over beschikbare archiefwaarnemingen (geen claim op volledige all-time historie), eurokosten per broker/jaar en aankoopkostenpercentage, muntnetwerkkosten apart als aantal overboekingen; verkoopstatistiek op bestaande FIFO-resultaten, onbekende verkopen uitgesloten. Nieuwe kaarten in Analyse > Rendement, privacy behouden. Referentiegevallen toegevoegd; integratievalidatie open.

- Gebruikerswens 30 november: € Per munt en % Per munt op Overzicht gebruiken uitsluitend volle, verschillend gekleurde lijnen, inclusief Cash/Overig en legenda, ook in zoom. Referentielijnen, totaalresultaat en afzonderlijke muntvergelijking ongewijzigd. Opgenomen in fase 4 zonder aparte release.

- CI 46520227244: 272 browser geslaagd, drie gefaald, 44 overgeslagen en drie niet uitgevoerd; Core 46520227622 groen. W20 behoudt bestaande benchmarkkaart/invoervelden bij hertekenen van Vergelijken; privacy bouwt kaart opnieuw zonder persoonlijke velden. Browsertest gebruikt echte route en controleert invoerbehoud. Legacy-synctest wacht expliciet op lopende sync, voert nieuwe sync uit en controleert remote inhoud; oorzaak van eerdere afwijking nog niet bewezen, geen productie-sync gewijzigd.

### D79 – Releasekandidaat 5.1.0 na fase 4 (30 november 2026)
Technische bronvalidatie op 9dfff26aaf5674e8f30b68962f2f203b01b949de: Tests 46521794342 (63/63 Node, 278 browser geslaagd, 44 overgeslagen, 0 gefaald), Core 46521794223 groen. Releasehead vereist opnieuw volledige CI; fysieke acceptatie en expliciet merge-/publicatieakkoord open. MINOR wegens nieuwe analysefuncties, geen schema- of Core-wijziging. Gebruiker geeft opdracht releasekandidaat voor te bereiden; geen toestemming tot merge/publicatie of overslaan fysieke acceptatie aangenomen. Gebouwde wensen uit de open wensenlijst naar changelog; fasestatus blijft kandidaat. Geen productiegegevens gebruikt.

### D80 – Fase 5 risico en plannen (1 december 2026)
Releasehead e642141e4ecfaf5890faafac08a78e188fea0c85: Tests 46524098156 (63/63 Node, 278 browser geslaagd, 44 overgeslagen), Core 46524098160 groen. Gebruiker accepteerde expliciet beperkingen en overslaan fysieke praktijkacceptatie; PR #92 gemerged op ea5f170. Pages-publicatie niet onafhankelijk geverifieerd; geen release/tag aangemaakt.
- Branch feature/phase-5-risk-planning vanaf ea5f170; gebundelde CI conform D78. W65/W43 pure module eerst: rendementen uitsluitend opeenvolgende waargenomen dagprijzen, Pearson-correlatie en bèta op gemeenschappelijke dagen (minimaal 30), geen nul voor ontbrekende data. Portefeuille-index alleen bij volledige gewichten en laatste aaneengesloten reeks; geen stille herweging. W43 geannualiseerd koersrendement en log-volatiliteit over dezelfde 365 dagen; minimaal 80% dekking en 30 dagrendementen, exacte begin/eindkoers, nulvolatiliteit geen ratio. Dit is geen Sharpe-ratio of persoonlijk rendement. Concentratie en stress met onveranderde cash; geen voorspelling, orders of nieuwe API. UI-integratie en tests nog open.

- D80 vervolg, bundel B: bestaande riskOf/btcBeta gebruiken geobserveerde dagrendementen en gedeelde rekenmodule. Gewogen index alleen laatste aaneengesloten volledig gedekte reeks. Stale actuele koers niet als dagpunt gebruikt. Onderlinge correlaties (alle paren), W43 365-dagen tabel met dekking, stress −20%, −50% en grootste positie −50% in Analyse > Risico; nieuwe kaarten verbergen persoonlijke informatie in privacy. Bestaande Wat als blijft behouden. Integratievalidatie open.

- D80 vervolg, bundel C (W46): bestaande Alleen bijkopen uitgebreid met verdeling van het exacte ingevoerde bedrag op centen (grootste rest, vaste volgorde bij gelijke rest), proportioneel naar tekorten ten opzichte van doel na inleg. Doelen binnen bestaande 0,05 procentpunt tolerantie genormaliseerd in berekening, niet in opslag. Nieuwe tabel toont percentages na inleg, bedrag per munt/cash en maximale afwijking vóór/na. Simulatie bevat geen directe koop/verkoopknoppen, bestaande volledige herbalancering blijft. Negatieve kas, ontbrekende/stale koersen, ongeldige doelen geblokkeerd; privacy verbergt kaart. Optionele koerssignalen en koppeling vaste inleg niet meegenomen. Vier referentietests toegevoegd; CI open.

- D80 vervolg, bundel D (W23): Analyse > Vergelijken toont alle actieve afzonderlijke portefeuilles onafhankelijk van selectie, ook als geselecteerde portefeuille leeg is. Netto-inleg uit dezelfde externe kasstromen als XIRR (D78); resultaat waarde minus netto-inleg inclusief eerder gerealiseerde kasstromen. XIRR/jaar, geen simpele procentvergelijking of ranking. Per portefeuille ontbrekende/stale koersen en openingskas zichtbaar, resultaat/jaarrendement niet berekend bij onbetrouwbare basis. Lege portefeuille waarde/inleg nul, geen rendement. Privacy verbergt gehele vergelijking. Geen schemawijziging. Browservalidatie nog open.

- D80 vervolg, bundel E: integratiecontrole W65/W43/W46/W23. Historische risicoberekening dedupliceert aanvragen en neemt bitcoin meteen mee; ontbrekende/ongeldige rendementen niet ingevuld. Oude risico- en Wat als-kaarten eveneens afgeschermd in privacy. Correlatieparen beperkt tot grootste 20 posities om kwadratische renderkosten te begrenzen, zichtbaar vermeld; W43 toont alle posities. W46 behoudt Koop-formulierknop (geen automatische transactie), verwerpt ongeldige bedragen in plaats van parseFloat-prefix; maximaal twee decimalen. W23 cashbasis conservatief. Drie browserreferenties toegevoegd, syntax/Node eerst via concept-PR, volledige CI daarna; geen merge of publicatie zonder akkoord.

### D81 – Releasekandidaat 5.2.0 na fase 5 (1 december 2026)
Technische bronvalidatie op 3461e66e74fff4c9abda0a4ccae57effa7fd01ef: Tests 46597734090 (75/75 Node, 284 browser geslaagd, 44 overgeslagen, 0 gefaald), Core 46597734112 groen. Alle drie nieuwe browserreferenties en W44 op telefoon- en laptopprofiel geslaagd. Releasehead vereist opnieuw volledige CI; fysieke acceptatie en expliciet merge-/publicatieakkoord open. MINOR wegens nieuwe analysefuncties. Alleen versie/cache en documentatie gewijzigd na technische bronvalidatie. Geen automatische acceptatie, merge, publicatie of fysieke testvrijstelling. Beperkingen D80 blijven gelden; optionele koerssignalen en vaste-inlegkoppeling niet gebouwd. Geen productiegegevens gebruikt.

### D82 – Patch 5.2.1, thema Donker (1 december 2026)
v5.2.0 geaccepteerd op 60ee21d042d094cbde298796408cf476007df415 (Tests 46599150336: 75/75 Node, 284 browser geslaagd, 44 overgeslagen; Core 46599150039 groen), fysieke praktijkacceptatie overgeslagen met expliciet akkoord; PR #93 gemerged op dacc43c. Pages-publicatie niet onafhankelijk geverifieerd.
Gebruiker heeft alle thema’s op laptop gecontroleerd; uitsluitend Donker te flets. Screenshot toont blauwe/grijze oppervlakken, gedempte semantische kleuren. Oorzaak in Donker-tokens, geen bewijs voor desktop-CSS-probleem. Alleen Donker-kleuren groen #22d483, rood #ff6a70, accent #6da8ff; behoud oppervlakken, neutrale tekst, overige thema’s en financiële logica. Accentknoppen donkere tekst voor contrast; themaswatch bijgewerkt. Uniform per thema op alle apparaten, ook telefoon indien Donker gekozen. Test exacte paletten en 4,5:1 contrast, volledige regressie; praktijkcontrole en afzonderlijk merge/publicatieakkoord open. Fase 6 nog niet gestart.


### D83 – Rapportageperioden, ontvangstclassificatie en houdtijd (1 dec 2026, v5.3.0 kandidaat)
- **Besluit:** lokale halfopen perioden met gedeelde resultaatberekening; stakingclassificatie via herkenbare notitieprefix; houdtijd uit resterende FIFO-lots.
- **Waarom:** aansluiting rapporten, behoud bestaand schema en oude clients, geen fictieve waardering of gestakete blootstelling.
- **Niet gekozen:** automatische classificatie, contractuele APY op basis van totaal bezit, nieuwe opslagstructuur. Bij ontbrekende blootstelling blijft W4 gedeeltelijk open.

### D84 – Prestatieoptimalisatie zonder nieuwe opslag of externe dienst (dec 2026, fase 7)
- **Besluit:** tijdelijke index per munt, promotie van gedeelde koersaanvragen en directe weergave van opgeslagen individuele grafieken met kwaliteitsmelding. Herhalen van transacties maakt uitsluitend een concept.
- **Waarom:** minder zoekwerk en minder blokkerende netwerkafhankelijkheid, zonder wijziging van financiële regels of Core.
- **Niet gekozen:** externe koersdienst/GitHub-koerstaak, ruimere API-limieten, persistente financiële rekenresultaten. Koude start zonder cache blijft afhankelijk van CoinGecko.

### D85 – Eén volledige regressie vóór releaseacceptatie (1 december 2026)
Verfijnt D75. Tijdens ontwikkeling gerichte syntax-, unit- en functietests op concept-PR; bij hoog risico zo nodig eerder volledige regressie. Bundel definitieve code, versie, serviceworker-cache, documentatie en testregistratie vóór ready for review. Eén volledige Tests en Core op exacte releasehead; bij falen of relevante wijziging opnieuw valideren. Geen acceptatie op oude commit of overgeslagen job. Main-vangnet en Pages-verificatie blijven; geen branchprotectie of workflowversoepeling zonder afzonderlijke beoordeling. Documentatie na publicatie apart, geen versieverhoging. Geen merge/publicatie zonder expliciet akkoord. Doel: dubbele volledige pre-release runs vermijden, niet testdekking verminderen.

### D86 – Stabilisatie als regressiebasis (1 december 2026, v5.5.1)
- **Besluit:** behoud bestaande functionaliteit en betekenis van financiële resultaten; beginsaldo bij expliciete kasadministratie nul, concrete chronologische kasconflicten zichtbaar; bestaande impliciete crypto-only basis blijft expliciet onderscheiden. Positieve/negatieve kleuren volgen bestaande thematokens. Gedeelde periodeberekening waar mogelijk; geen fictieve boekingen. Voorlopige XIRR en deel-TWR alleen onder gedocumenteerde voorwaarden. Nieuwe functies mogen geaccepteerde werking niet stilzwijgend vervangen.
- **Waarom:** praktijkbevindingen v5.5.0; v5.5.1 technisch gevalideerd en door gebruiker functioneel geaccepteerd na publicatie.
- **Niet gekozen:** ontbrekende gegevens invullen met aannames, ongedocumenteerde regressies, volledige fysieke acceptatie als uitgevoerd registreren. D85 blijft gelden.

### D87 – Publieke marktdata en volglijstreferentie (1 december 2026, v5.6.0 kandidaat)
- **Besluit:** W25 publieke CoinGecko-marktgegevens lokaal cachen, EUR-marktwaarde en expliciet USD-verandering. Dominantieverschil uitsluitend uit vergelijkbare tijdstempels. W26 vaste EUR-koersreferentie als optionele velden in watch-record; ontbrekende referentie niet afleiden uit mod, nieuwe meting expliciet. Alle clients bijwerken voor betrouwbare nieuwe meetsemantiek.
- **Waarom:** behoud bestaande functionaliteit en dataformaat, begrensde belasting, geen verzonnen rendementen.
- **Niet gekozen:** extra koersdienst, terugdatering zonder bewijs, automatische schema-upgrade, aangepaste financiële rekenregels. D85/D86 gelden.

### D88 – Actieve ontwikkeling afsluiten (1 december 2026, v5.6.0)
- **Besluit:** op expliciet verzoek van de gebruiker eindigt de actieve functionele ontwikkeling na fase 8B. Fase 8 is afgesloten met uitgestelde wensen; de resterende wensen, technische beperkingen en openstaande fysieke acceptaties blijven geregistreerd. Geen actieve vervolgplanning.
- **Waarom:** de gebruiker is tevreden met de huidige functionaliteit en wil de overige uitbreidingen op de wensenlijst laten staan.
- **Niet gekozen:** resterende wensen als gerealiseerd markeren, fysieke tests als uitgevoerd registreren, nieuwe releases plannen of de repository archiveren. Eventuele toekomstige ontwikkeling vereist een nieuw besluit; bestaande release- en beveiligingsafspraken blijven gelden.

### D89 – Afzonderlijk synchronisatieonderhoud (1 december 2026, v5.6.1 kandidaat)
- **Besluit:** onderhoud buiten de afgesloten functionele roadmap. Toon lokale mutatietijdstippen en aantallen via wolkicoon; onderscheid lokale instellingen en gedeelde gegevens; behoud actuele kluis en verwijderledger bij administratieve saves. Laat openstaande wijzigingen en opslagfouten zichtbaar.
- **Waarom:** praktijkmelding van terugkerend kasconflict na apparaatwissel; oorzaak nog niet definitief bewezen. Geen fictieve kasboekingen of onderdrukking van echte conflicten.
- **Niet gekozen:** nieuwe Core-release, verplichte migratie, heropening roadmap, publicatie zonder acceptatie. D85 en D88 blijven gelden.

### D90 – Absolute historische winst/verliesgrafiek (2 december 2026, v5.7.0 kandidaat)
- **Besluit:** vijfde grafiekoptie op Overzicht en zoom; waarde inclusief cash minus netto-inleg, of zonder kasadministratie waarde minus FIFO-kostprijs plus gerealiseerd resultaat. Hergebruik historische waardering en gekozen valuta; nullijn, semantische kleuren en neutrale privacyweergave.
- **Waarom:** stortingen en opnames mogen op zichzelf het absolute resultaat niet wijzigen. Bestaande grafieken behouden hun betekenis.
- **Niet gekozen:** nieuwe opslag, gewijzigde boekhouding, fictieve historische koersen of algemene heropening roadmap. D85 blijft gelden; technische en fysieke acceptatie open.

### D91 – Wachtwoordreparatie via onderhoudsversie PWA-Core v1.6.1 (28 december 2026, v5.8.1 kandidaat)
- **Besluit:** neem de officiële onderhoudsversie v1.6.1 over in een eigen distributie-PR. De opdrachtgever koos op 28 december 2026 voor voorbereiding; merge en publicatie vragen apart akkoord.
- **Waarom:** in v1.6.0 kan een wachtwoordwijziging tijdens een lopende opslag nieuwe gegevens met oude overschrijven. De onderhoudsversie wijzigt alleen `js/core/vault-factory.js`.
- **Niet gekozen:** overstap naar de nieuwste Core-reeks, omdat die meer wijzigt dan deze reparatie; een lokale aanpassing van het Core-bestand. D85 en D88 blijven gelden.

### D92 – Geverifieerde archivering van oude versleutelde opslag (31 december 2026)

**Aanleiding:** de gedeelde localStorage-limiet kan synchronisatie blokkeren wanneer zowel de oude versleutelde kluis als de actieve Core-kluis lokaal aanwezig zijn.

**Besluit:** D59 wordt uitsluitend aangevuld en gedeeltelijk vervangen voor de permanente lokale bewaring van `cpt.vault` en `cpt.vcharts`. Deze mogen na afzonderlijke gebruikersbevestiging worden verwijderd wanneer een volledig, gecontroleerd en herstelbaar versleuteld archief beschikbaar is.

- Archivering vindt uitsluitend plaats in de bestaande private synchronisatierepository, onder `Archive/Cryptotracker/`, met een unieke bestandsnaam en zonder overschrijving.
- Het archief bevat de oorspronkelijke versleutelde kluis, grafiekcache en bijbehorende sleutelmetadata.
- Beide versleutelde onderdelen worden afzonderlijk gecontroleerd met het bestaande herstelwachtwoord. De bestaande cryptografische functies blijven leidend.
- Archivering en lokale verwijdering zijn afzonderlijke handelingen.
- Verwijdering vereist een opnieuw gecontroleerd extern archief, ongewijzigde lokale brongegevens, een geldige sessie, bevestigde Core-opslag, geen andere appvensters en geen bekende wachtende appupdate.
- `cpt.lock` en alle Core-opslagsleutels blijven behouden.
- Bij ontbrekend bewijs, opslagfouten, conflicten of ongeldige sessies wordt verwijdering geblokkeerd.
- Herstel vanuit een lokaal archiefbestand is offline mogelijk bij passende bestaande sleutelmetadata en afwezigheid van een actieve Core-kluis. Bestaande afwijkende gegevens worden niet overschreven.
- PWA-Core v1.6.1, het actieve synchronisatiepad, het gegevensschema, de financiële berekeningen en de app-identiteit blijven ongewijzigd.

**Autorisatie:** issue #116, comments 8248542432 en 8248951997; Governance-reservering A-CPT-ARCHIVE, comment 8248989493.

**Technisch bewijs:** commit `dffa7d34298c1c8ec5d9cd11e7b55da2986cecc9`, tree `f8608350a92bfa9fcb215212a8c072685e0d2d31`. De 34 gerichte verwijderingsbrowsertests zijn geslaagd, inclusief twee tests met de werkelijke Chromium-opslaglimiet.

**Beperkingen:** het restrisico van een oud appvenster dat na de venstercontrole wordt geopend, vereist centrale beoordeling. Een eerder mislukte Core-opslaghandeling blijft een blokkade. De fysieke praktijkacceptatie en definitieve releasevalidatie staan nog open.

Dit afzonderlijk geautoriseerde onderhoud heropent de functionele roadmap uit D88 niet. Het besluit vormt geen toestemming voor merge, publicatie of verwijdering van productiegegevens.

### D93 – W70 uitbreiden naar een leeg herstelprofiel

Geert autoriseerde [W70.1–W70.6](https://github.com/Gertjun/Cryptotracker/issues/116#issuecomment-8256021451) als aanvulling op D92. Een geïsoleerd leeg profiel mag na verificatie de oorspronkelijke cpt.lock overnemen. Beide versleutelde onderdelen worden met bestaande functies afzonderlijk geauthenticeerd. De kluis wordt als laatste geschreven. Bij uitval blijven exact passende tussenresultaten bruikbaar voor hervatting. Afwijkende opslag en actieve Core-opslag blokkeren herstel.

De app controleert vóór lokale verwijdering ook de feitelijk opgeslagen Core-envelope en apparaatinstellingen. Er komt geen extra opslagpoging of nieuwe cryptografie. Verwijdering over twee sleutels blijft niet-atomair. Bij gedeeltelijke verwijdering stopt de procedure. Herstel gebeurt in een apart profiel, met behoud van de actieve kluis.

[Bewijs en resterende beslispunten](docs/W70.md). D64/D75/D85 en de bestaande acceptatiepoorten blijven gelden. Geen vrijgave voor release of productiehandelingen.
