# Mobile-first ontwerpstandaard

Status: overeengekomen ontwerprichting, 29 november 2026. Visuele praktijkacceptatie nog open.
Basis: main b4266226f68777a96eeb3c4dd4384ecdc5a96813, app 4.4.0, Core 1.4.0.

## Uitgangspunten
- Professionele, rustige financiële interface; mobile-first, details op aanvraag.
- Behoud de vier hoofdbestemmingen en gedeelde Core-navigatie; wijzig geen vastgepinde Core-bestanden.
- Rustig standaard op telefoon, uitgebreid op desktop; keuze per apparaat, tablet configureerbaar. Bestaande voorkeuren en functionaliteit behouden.
- Overzicht: waarde, expliciet benoemd resultaat en grafiek eerst, daarna bezittingen; cash, doelen, verdeling, sentiment en volglijst secundair en configureerbaar.
- Bezittingen: naam, aantal, waarde en gekozen resultaat; overige periodes en gemiddelde aankoopprijs in uitgebreide modus. Maak onderscheid tussen koersverandering en portefeuilleresultaat.
- Muntpagina: Positie, Transacties, Markt, Tools; behoud alle acties en bestaande routes.
- Analyse: Rendement, Vergelijken, Risico, Plannen, Administratie; details uitklapbaar; toekomstige metrics pas na financiële validatie.
- Transacties: zoekveld, inklapbare filters en totalen, bestaande edit/exportacties. Instellingen: uitklapbare categorieën.
- Grafieken: één primaire lijn, maximaal één rustige referentielijn standaard; overige lijnen en transactiemarkeringen optioneel; 3–4 subtiele horizontale rasterlijnen, leesbare tijd- en waardeschaal, geen misleidende ontbrekende data. Alle bestaande perioden behouden via aanvullende keuze. Aanraken/toetsenbord en vergroting behouden.
- Centrale CSS-tokens voor kleur, ruimte, typografie en grafieken; alle bestaande thema's behouden. Voorgestelde donkere kleuren bg #101722, panel #192330, tekst #E6EDF5, accent #90B5E5, positief #62CBA0, negatief #DF8585. Licht bg #F4F6F9, panel #FFFFFF, tekst #202B39, accent #38659B, positief #227A52, negatief #B84343. Pas aan indien contrast onvoldoende.
- Bedragen 32–36px, secties 17–20px, tekst 14–16px, secundair 12–13px; aanraakdoelen minimaal 44px, ruimte 16–24px waar passend; geen kleur als enige informatiedrager.

## Acceptatie
- 320, 393, 768, 1024, 1920 en 3840 CSS-pixels; portrait/landscape, 100–200% zoom, safe areas, geen horizontale pagina-overflow.
- Alle thema's, WCAG 2.2 AA, toetsenbord, focus, VoiceOver; relevante tests met lange bedragen, lege data, ontbrekende koersen en grote datasets.
- Alle bestaande acties, routes, gegevens, offline modus, privacy en Core-lock/sync behouden. Geen schemawijziging voor louter presentatie.
- Vergelijk screenshots voor en na, fysieke iPhone/iPad Safari en geïnstalleerde PWA, Windows Chrome/Edge.
- Prototype v1: 160 Chromium-controles geslaagd op 320x568, 393x852, 768x1024, 1920x1080, 3840x2160, twee thema's en twee dichtheden; scherminhoud/overflow/JS-fouten. Geen echte data, geen volledige interactie- of contrasttest, geen visuele praktijkacceptatie. Lokaal bestand werd door browserbeleid geblokkeerd; HTML rechtstreeks geladen.
- Prototype is illustratief, geen financiële rekenkern of productiecode. Geen release zonder afzonderlijke acceptatie.

## W63.1 implementatie
Centrale app-eigen tokens in css/design-tokens.css, standaard donker/licht volgens overeengekomen palet; overige vier thema's behouden. Scriptvoorbeeld en browserkleur aangepast; CSS offline precache. Integrale contrast- en fysieke beoordeling volgt. Geen Core-pinwijziging.

### Contrastcorrectie W63.1
De lichte positieve tekstkleur is aangepast van #227A52 naar #17633F nadat axe onvoldoende contrast meldde op munt- en transactieschermen. Bestaande toegankelijkheidstests blijven ongewijzigd; CI-verificatie vereist.

## W63.2 implementatie – eerste stap
App-inhoud: afzonderlijke layoutregels, minimale breedten van hoofdblokken, veilige zijmarges, portefeuillekeuze die kan omlopen, analyse-subnavigatie met 44px doelen en twee kolommen op smalle schermen. Core-navigatie en routes ongewijzigd. Dichtheidskeuze volgt bij de inhoudsschermen; nog geen visuele praktijkacceptatie.

W63.2 vervolg: apparaatinstelling Weergavedichtheid (Automatisch/Rustig/Uitgebreid), met centrale afstanden. Voorlopig wijzigt dit alleen witruimte; inhoudsselectie volgt W63.3 en verdere schermen. Core-device-settings bestaande opslag, geen payloadschemawijziging. Browserregressie toegevoegd voor selectie en herladen.

## W63.3 eerste stap
Rustige modus plaatst bestaande secundaire kaarten na de configureerbare bezittingen/volglijst, in één native uitklapbaar blok. Standaard open om de bestaande toegang en testdekking te behouden; open/dicht blijft tijdens hertekenen behouden. Uitgebreid behoudt de oorspronkelijke kolomindeling. Geen duplicatie van HTML-ID's, geen gewijzigde berekening. Visuele en CI-acceptatie volgen.

W63.3 vervolg: mobiele bezittingen tonen in rustige modus naam, hoeveelheid, waarde en gekozen resultaat; gemiddelde aankoopprijs en vier koersperioden achter één bediening Koersdetails tonen/verbergen. De tijdelijke keuze blijft bij koersrenders behouden; uitgebreide modus toont details standaard. Desktopkolommen blijven configureerbaar zoals voorheen; rustige desktopkolomselectie is niet gewijzigd. Geen financiële formule gewijzigd. CI en fysieke acceptatie open.

## W63.4 – grafische vernieuwing
Uitvoeringsvolgorde: a inventarisatie en tokens, b portefeuille, c muntgrafiek, d vergelijking/rendement, e overige analyses, f interactie en integrale regressie. Bestaande SVG/HTML: paintPf/drawPfZoom, paintAssets, drawChart, cmpCard, retChart/cumLine, benchmark en analytische kaarten. Geen nieuw framework of rekenmethode.
Eerste stap a/b: neutrale primaire waardelijn, gestippelde referentie voor netto-inleg/geïnvesteerd, expliciete legenda in normaal en vergroot venster, subtiel raster en gelijke tickdoelstelling. Geen gekleurde resultaatvlakken. Bestaande schalen, periodekeuze, koerskwaliteitsblokkades, privacygedrag en markeringen blijven in deze stap intact; optionele markeringen, verdere toegankelijkheid en schaalbeoordeling volgen. Fysieke acceptatie en CI nog open.

W63.4b eerste stap: transactiemarkeringen standaard uit, apparaatvoorkeur pMarkers, één gedeelde keuze in overzicht en zoom. Privacy onderdrukt transactiemarkeringen en bedragen in de toegankelijkheidsnaam en waardetekst van de portefeuilleslider. Gerichte browserregressie toegevoegd; CI, overige privacyoppervlakken, assen en fysieke acceptatie blijven open.

W63.4b vervolg: gedeelde tijdnotatie in overzicht en zoom, adaptieve grafiekhoogte en aslabels (drie op smalle grafiekcontainers), focusrand binnen het plotvlak. Privacy verbergt de waarde-as en bedragen in de zoominformatie en muntlegenda; toetsenbordreset zet ook ARIA-waarde terug naar het eindpunt en geschatte/verouderde koersen worden in de waardetekst gemeld. Geen financiële berekening of eenheidsconversie veranderd. Browserregressie toegevoegd voor zes breedtes en privacy in zoom; CI en fysieke acceptatie open.


W63.4c: individuele muntgrafiek gebruikt dezelfde neutrale koerslijn, referentiestijl, adaptieve assen en apparaatvoorkeur pMarkers. Aankoopmarkering inclusief kosten (open), verkoopmarkering bruto koers (gevuld); privacymodus verwijdert beide en de gemiddelde aankoopprijs. Koerspunten gebruiken waarnemingstijd; grote tijdsgaten worden onderbroken. Toetsenbord en schermlezer behouden openbare koersinformatie. Eerste twee stappen gevalideerd op dfb2e91; afrondende regressie en fysieke acceptatie open.


W63.4c vervolg: layout/perioden en verkoopmarkeringen CI groen op 9cdc344. Aanvullende gecontroleerde koersreeksen toetsen waarnemingstijd, tijdsgaten, toekomstige punten, eenheden, ontbrekende BTC-factor en kleine koersen; fysieke acceptatie blijft open.


W63.4c: gecontroleerde koerskwaliteits- en eenheidstests groen op 7c5baf0. Afsluitende browserregressie gebruikt de echte historische BTC-lookup met vaste koershistorie en controleert afzonderlijk aan-/verkoopmarkeringen, uitschakeling en privacy. Fysieke acceptatie blijft open.


W63.4c technisch gereed op 2d3fe88 (Tests en PWA-Core validation groen). W63.4d eerste stap: % Totaal gebruikt één neutrale primaire lijn en behoudt de bestaande rendementscijfers en nullijn waar deze binnen de schaal valt; geen lijn bij volledig ontbrekend rendement. Meerdere muntreeksen behouden hun onderscheidende kleuren. CI en fysieke acceptatie open.


W63.4d.2: muntvergelijking behoudt kleur én lijnpatroon per munt, krijgt uniforme procentuele rasterlijnen en responsieve hoogte/tijdas, een toegankelijke samenvatting en een melding bij onvoldoende overlappende waarnemingen. Bestaande normalisering en eindpercentages behouden voor geldige koersreeksen. CI en fysieke acceptatie open.


W63.4d.3: benchmarkgrafiek met neutrale primaire lijn en gestippelde referentie, centrale hoogte, euro-as, legenda en toegankelijkheidsnaam. In privacymodus wordt de persoonlijke benchmark volledig verborgen. Bestaande benchmarkberekening, inclusief toelichting over kosten en oude koersgegevens, behouden. CI en fysieke acceptatie open.


W63.4d.4: periodieke rendementsgrafieken behouden positieve/negatieve staven en bestaande cumulatieve berekening; cumulatieve lijn, eindlabel, raster en legenda volgen centrale grafiektokens in normaal en vergroot beeld. Privacymodus verbergt de volledige persoonlijke grafiek inclusief schermlezerbeschrijving en tooltipbedragen. Andere financiële oppervlakken vallen buiten deze wijziging. CI en fysieke acceptatie open.


W63.4d.4 gevalideerd op 8702855. W63.4d.5 voegt integrale browserregressie toe voor benchmark, muntvergelijking en periodiek rendement op zes CSS-breedtes en twee thema’s. De gedeelde primaire lijnkleur wordt via computed style gecontroleerd. De afzonderlijke regressies dekken de berekeningen, ontbrekende data en grafiekprivacy; fysieke leesbaarheid, contrast en platformacceptatie blijven open.


W63.4d technisch gereed op f8a404c. W63.4e.1: portefeuilleverdeling behoudt compacte horizontale balk, gebruikt gedeeld PAL-palet, zichtbare titel en semantische responsieve legenda met percentages. Privacymodus verbergt segmenten, waarden en verhoudingen; bestaande ontbrekende-koersblokkade blijft. Cash behoudt afzonderlijke grijstint. Berekening ongewijzigd. CI en fysieke acceptatie open.


W63.4e.1 technisch gevalideerd op ecd769f. W63.4e.2: risico, beta en vaste-inlegvergelijking blijven tabellen; geen onnodige nieuwe grafieken. De historische inleggrafiek krijgt centrale primaire kleur/raster en wordt inclusief tooltips en schermlezerbeschrijving verborgen in privacymodus. Ongeldige waarden worden niet als nul getekend. Financiële berekening ongewijzigd. CI en fysieke acceptatie open; privacy van overige tabellen en formulieren niet met deze grafiekwijziging gevalideerd.


W63.4e.3: marktsentiment behoudt functionele kleurzones en openbare waarde in privacy, met semantische meter. Rendementskalender verbergt persoonlijke bedragen en kleurvlakken in privacy. Doelen krijgen een toegankelijke voortgangsbalk, centrale primaire kleur en afscherming van namen, bedragen en voortgang in privacy. Bestaande kalendercontrastfunctie en rekenmethoden behouden; contrast op fysieke apparaten nog te beoordelen. CI open.


W63.4e technisch gereed op 52e3a26. W63.4f.1: gedeelde portfoliobediening synchroniseert ARIA-waarde ook bij muisbeweging, reset bij touchcancel, verbergt markerknop en perioderesultaat in privacy, en onderscheidt meerdere lijnen met patronen in grafiek en legenda. Portfoliogevormte en bestaande privacy-slider blijven behouden. Verdere beoordeling van persoonlijke hoverinformatie, contrast en fysieke toegankelijkheid blijft open.


W63.4f.1 herstel: CI 46454513830 faalde uitsluitend op desktop touchcancel-reset (verwacht laatste index 368, feitelijk 0). Expliciete DOM-eventlisteners voor touchend en touchcancel vervangen event-handlerproperties, zodat ook configuraties zonder native touch-handlerproperty de gebeurtenis ontvangen. De oorspronkelijke regressietest blijft ongewijzigd. Nieuwe CI vereist.


W63.4f.1 herstel technisch groen op 33dcb5c. W63.4f.2: persoonlijke hovergegevens op het overzicht worden vervangen door datum en privacytekst; grafiekvorm en ARIA-navigatie blijven behouden. Contrastregressie controleert primaire lijn, referentielijn en assen tegen kaartachtergrond in alle zes thema’s (3:1 grafische elementen, 4,5:1 aslabels). Dit is geen volledige WCAG-audit; contrast van individuele categoriekleuren en fysieke platformacceptatie blijven open.


W63.4f.2 herstel: CI 46458981496 liet beide contrastregressies stranden op een dubbel ge-escapete digit-regex; privacyregressie geslaagd. Parser valideert expliciete RGB(A)-notatie en geeft bij afwijkende waarden een duidelijke fout. Onafhankelijke berekening op de zes actuele thematokens bevestigt alle primaire en referentie/axis-drempels. Browser-CI blijft vereist; acceptatiegrenzen ongewijzigd.


## W63.4 – technische afsluiting (30 november 2026)

Broncommit `bc47ed0c82a96a842a4709c554a44159a2d44e1c`: [Tests](https://github.com/Gertjun/Cryptotracker/actions/runs/46460904461) en [PWA-Core validation](https://github.com/Gertjun/Cryptotracker/actions/runs/46460904455) voltooid met success. W63.4a–f technisch gereed binnen de gedocumenteerde scope. De herstelregressies voor touchcancel en contrastparser zijn groen; geen versoepeling van testcriteria. Cache `crypto-portfolio-4.4.0-core1.5.0-w63-charts-r`.

Beperkingen: fysieke acceptatie op iPhone/iPad Safari en geïnstalleerde PWA, Windows, leesbaarheid/contrast van individuele categoriekleuren en schermlezerpraktijk blijven open. Geen volledige WCAG-conformiteitsclaim; privacy is een weergavemodus, geen beveiligingsgrens. Portfoliogevormte blijft zichtbaar; overige financiële tabellen en formulieren vallen buiten grafiekscope. Geen nieuwe financiële methode geïntroduceerd. Geen merge of publicatie. Volgende stap: resterende mobile-first schermen inventariseren tegen ontwerpstandaard en W37; fysieke acceptatie gebundeld voorbereiden.


## W63.5.1 – muntdetail
Eerste stap: zichtbare sectiekoppen Positie, Markt, Tools en bestaande Transacties, toegankelijke regio’s voor de hoofdgroepen. Bestaande kaartinhoud, bediening, financiële berekeningen en routes blijven intact. Mobiele transacties blijven vóór rekentools; desktopgrid blijft behouden. Volgende stap: rustige modus en details op aanvraag, met behoud van acties en toestand. CI en fysieke acceptatie open.


W63.5.1 groen op 146c7fe. W63.5.2: rustige muntweergave gebruikt native details voor Markt en Tools, standaard dicht per munt, toestand behouden bij hertekenen van dezelfde munt. Uitgebreid blijft open. Positie en transacties blijven zichtbaar. Bestaande rekenhulpen en alerts blijven in DOM, geen rekenwijzigingen. Tests openen secties via de nieuwe bediening; bestaande criteria behouden. CI en fysieke acceptatie open.


W63.5.2 technisch groen op f5c8837 (Tests 46479404405, PWA-Core validation 46479404321). W63.5.3: integrale regressie op zes CSS-breedtes en beide dichtheden, 44px disclosures, bereikbaarheid van alert/rekentools/volgknop, unieke IDs en pagina-overflow. Afzonderlijke synthetische bezitssituaties toetsen open positie, volledig gesloten positie en munt zonder transacties. Geen applicatiecode gewijzigd; CI en fysieke acceptatie open.


W63.5.3 herstel: CI 46482279825: 232 geslaagd, 2 gefaald, 44 overgeslagen. Beide layoutregressies groen; test van munt zonder transacties faalde doordat de fixture geen volglijstregistratie had. renderInner accepteert de muntroute alleen bij transacties of isWatched. Test gebruikt nu de bestaande volgknop vóór het leegmaken van de synthetische transacties en controleert de volglijststatus expliciet. Alle oorspronkelijke assertions behouden. Geen applicatiecode gewijzigd; nieuwe CI vereist.


## W63.5 – technische afsluiting
Broncommit 1db6603: Tests 46483931410 en PWA-Core validation 46483930855 groen. Zes breedtes, beide dichtheden, open/gesloten/volglijstpositie en bestaande acties gevalideerd. Fysieke acceptatie blijft open.

## W63.6.1 – transacties
Bestaande zoekfunctie en filters behouden; actieve transactietypeknoppen krijgen aria-pressed, alle filterbediening minimaal 44px en één zichtbare resetactie bij actieve zoekopdracht of filters. Reset wijzigt uitsluitend schermfilter en paginalimiet, niet de administratie. Bestaande export en berekeningen ongemoeid. CI en fysieke acceptatie open.

W63.6.1 technisch groen op 1ea337e (Tests 46485134601, PWA-Core validation 46485134425). W63.6.2: integrale browserregressie op zes CSS-breedtes en beide dichtheden voor bereikbaarheid van zoekveld, filters en export, 44px filterdoelen, lege zoekresultaten, reset, pagina-overflow en ongewijzigde transactiedata. Geen applicatiecode gewijzigd; CI en fysieke acceptatie open.

## W63.6 – technische afsluiting
Broncommit 5000a36: Tests 46486871347 en PWA-Core validation 46486871364 geslaagd; zes breedtes, beide dichtheden, filters en bereikbaarheid van export technisch gevalideerd. Fysieke acceptatie blijft open.

## W63.7.1 – Instellingen
Op smalle schermen zijn de bestaande zeven categorieknoppen zichtbaar en springen ze naar de bijbehorende instellingen. Alle formulieren blijven gemonteerd; bestaande desktopselectie en opslag blijven intact. Statuslabels mogen omlopen. Dit is een eerste navigatiestap, nog geen uitklapbare categorieën. CI en fysieke acceptatie open.

W63.7.1 herstel: Tests 46489063510 (237 geslaagd, 3 gefaald, 44 overgeslagen), Core validation groen. Oude telefoonregressie verwachtte verborgen categorieknoppen; aangepast aan de nieuwe zichtbare navigatie met zeven categorieën, overige controles behouden. Nieuwe regressie controleert de categorie-ingang (Thema) direct in viewport en Weergavedichtheid na scrollen binnen de categorie; behoud van onopgeslagen velden en overflowcontrole blijven intact. Geen applicatiecode gewijzigd. Nieuwe CI vereist.

W63.7.1 herstel groen op 22fed95 (Tests 46490341425, PWA-Core validation 46490341419). W63.7.2: mobiele instellingen tonen één geselecteerde categorie tegelijk; zeven knoppen met aria-controls, bestaande formulieren blijven gemonteerd en onopgeslagen waarden blijven bij categoriewisseling behouden. Portefeuillebeheer opent expliciet de juiste categorie. Telefoonregressie bezoekt alle categorieën, axe controleert alle zeven categorieën in alle zes thema’s. Desktopselectie blijft behouden. CI en fysieke acceptatie open.

W63.7.2 technisch groen op b7b4dfb (Tests 46491945423, PWA-Core validation 46491944790). W63.7.3: integrale browserregressie op zes CSS-breedtes en beide dichtheden. Alle zeven categorieën worden werkelijk geopend; 44px navigatiedoelen, gekoppelde aria-controls, precies één zichtbaar paneel, unieke IDs, pagina-overflow en behoud van onopgeslagen repositoryveld en transacties worden gecontroleerd. Geen applicatiecode gewijzigd; CI en fysieke acceptatie open.

W63.7.3 herstel: Tests 46492826416: 241 geslaagd, 1 gefaald, 44 overgeslagen; Core validation groen. Laptopprofiel 320px/Rustig/Weergave overschrijdt viewport. Broncode toont intrinsieke minimumbreedtes in themagrid, tweekolomsvelden en segmentknoppen als waarschijnlijke oorzaak. Instellingen krijgen krimpbare gridkolommen en controls, op <=430px één kolom voor dubbele velden en twee themakolommen. Overflowcriterium ongewijzigd; diagnose vermeldt nu viewport, scrollbreedte en uitstekende elementen. Geen financiële of opslagwijziging. Nieuwe CI vereist.

## W63.7 – technische afsluiting
Broncommit 079704e: Tests 46493807516 en PWA-Core validation 46493807254 groen. Zes breedtes, beide dichtheden, alle zeven categorieën, formulierbehoud en zes thema’s technisch gevalideerd. Fysieke acceptatie blijft open.

## W63.8.1 – Analyse
Eerste stap: herkenbare sectiekop en korte beschrijving per bestaande bestemming, benoemde inhoudsregio en dezelfde uitleg bij lege administratie. Vier bestaande routes blijven intact; Risico blijft voorlopig binnen Vergelijken, zoals in de bestaande navigatie. Een eventuele afzonderlijke risicobestemming en details op aanvraag volgen na beoordeling van de bestaande functies. Geen wijziging in financiële methoden of kaartinhoud. CI en fysieke acceptatie open.

W63.8.1 technisch groen op 9d1eedb (Tests 46495710986, PWA-Core validation 46495710996). W63.8.2: afzonderlijke bestemming Risico met bestaande risico-, beta- en Wat als-kaarten. Vergelijken behoudt benchmark, vaste inleg en muntvergelijking. Risicokoersupdates hertekenen de nieuwe route; oude routes blijven bestaan. Vijf navigatielinks, laatste link op smalle schermen over twee kolommen. Lege open positie krijgt expliciete melding. Bestaande financiële methoden ongewijzigd. Route-, layout-, smoke-, toegankelijkheids- en beta-regressies aangepast/uitgebreid. CI en fysieke acceptatie open.

W63.8.2 technisch groen op 836d1cc (Tests 46497392490, PWA-Core validation 46497392476). W63.8.3 eerste disclosure: risico- en betatabellen per munt zijn in Rustig (ook Automatisch op smalle schermen) op aanvraag, in Volledig standaard geopend. Portefeuillerisico, beta-hoofdtekst, methodetoelichting en meldingen over ontbrekende koersen blijven direct zichtbaar. Native details, status bij hertekenen behouden in Rustig. Geen rekenmethoden gewijzigd. CI en fysieke acceptatie open.

W63.8.3 herstel: Tests 46498887704 (246 geslaagd, 2 gefaald, 44 overgeslagen), Core validation groen. Beide telefoon-a11y-tests liepen vast door dynamische nth-index van gesloten details na openen eerste paneel. Gebruik vaste data-rep-detail-identifiers, open beide panelen indien nodig en eis zichtbare tabellen vóór axe-controle. Geen appcode gewijzigd; alle toegankelijkheidscontroles behouden. Nieuwe CI vereist.

W63.8.3 risicodisclosures groen op fa0471e (Tests 46500082702, PWA-Core validation 46500082924). Tweede stap: Rendement toont totaal over de getoonde perioden direct; periode- en jaartabellen op aanvraag in Rustig, standaard geopend in Volledig. Koerswaarschuwing en grafiek blijven zichtbaar. Vergroten via bestaande expliciete knop (niet meer via hele kaart, zodat een detailklik geen zoom opent). Berekeningen ongewijzigd. CI en fysieke acceptatie open.

W63.8.3 rendementdetails groen op ee4870d (Tests 46501178239, Core validation 46501178063). D75: resterende W63.8.3, W63.8.4 en W37 bundelen op concept-PR; lichte checks, daarna volledige fasevalidatie op actuele head. CI-configuratie nog te verifiëren.

D75 quick-job groen op 46a82ee, browser/Core jobs bewust skipped. W63.8.3: DCA-detailtabel op aanvraag in Rustig; de bestaande uitkomst en schattingsmelding blijven zichtbaar. Plannen/Administratie behouden bestaande interactieve kaarten en reeds aanwezige uitklapdetails, controlewaarschuwingen blijven direct zichtbaar. W37 eerste native uitlegdetails voor gerealiseerd/ongerealiseerd, netto inleg, FIFO en risico; geen hover vereist. Volledige CI uitgesteld tot fasebundel.

## Fase 3 – integrale acceptatiekandidaat
Quick-job 46503959560 op fbdd65b groen; volledige browser/Core nog uitgesteld volgens D75. W37 aanvullend: uitleg op muntdetail, benchmark en correlatie/bèta; native toetsenbordbediening, zichtbare focus en tijdelijke openstatus bij hertekenen. Uitklapbare DCA-tabel en behoud van uitkomst getest. Alle zes thema’s krijgen een afzonderlijke axe-controle met uitleg geopend. De 60 Analyse-combinaties controleren navigatie, pagina-overflow en unieke IDs, behoud van transacties. De implementatie is kandidaat, niet geaccepteerd. Volledige jobs tests en validate-core-pin moeten daadwerkelijk groen op actuele head, daarna fysieke iPhone/iPad/Windows-acceptatie (Safari/PWA, Chrome/Edge, VoiceOver, zoom, safe areas, oriëntaties, echte data). Geen merge/release zonder afzonderlijk akkoord.

Fase-3 eerste volledige acceptatie op cfd58fd: Core 46504761284 groen; Tests 46504761042: 267 geslaagd, 2 gefaald, 1 flaky, 44 skipped. W37 verliest openstatus op muntdetail vóór asynchrone toggle; live DOM wordt nu synchroon vastgelegd vóór renderCoin/renderReports, afgekoppelde events genegeerd, focus op detailbediening herstelbaar. Regressie uitgebreid met sluiten/hertekenen, focus en directe open/render in dezelfde taak. W63.8 meettest vereist vijf zichtbare links en pollt dezelfde 44px-grens met context; geen grensverlaging. Beide bevindingen in één herstelcommit, volledige hervalidatie vereist. Geen financiële wijziging.

## Technische afsluiting fase 3 / v5.0.0
Broncommit 8c2060643ec105e225dbfd3f182abdf86c662b1f: Tests 46505902546 (39 Node, 270 browser geslaagd, 44 overgeslagen), Core validation 46505902561 geslaagd. Gebruiker accepteert fase 3 en slaat fysieke praktijkacceptatie expliciet over met risicoacceptatie. Geen fysieke resultaten geclaimd; beperkingen Safari/PWA, VoiceOver, fysieke schermen en individuele categoriekleuren blijven geregistreerd. Zie D76. Releasekandidaat 5.0.0 vereist actuele volledige CI.

W68 praktijkbevinding na v5.0.0: € Totaal krijgt semantische resultaatkleur opnieuw, op basis van bestaande getrapte inlegreferentie. Neutrale basis blijft voor gelijkstand en privacy; referentie en lijnvorm behouden. Legenda, slidertekst en zoom consistent. Geen wijziging in muntgrafieken, % Totaal of financiële formules. Patch 5.0.1, CI open.

W68 vervolg v5.0.2: geen neutrale onderlaag buiten privacy. Groen/rood en eventuele neutrale gelijkstandssegmenten vormen samen één waardelijn; afzonderlijke neutrale legenda verwijderd buiten privacy. Referentie en zoom blijven intact.
