# PWA Improvement Program – fase 8 Cryptotracker

Start 3 december 2026. Centraal plan [PWA-Core #71](https://github.com/Gertjun/PWA-Core/pull/71), 8a976bc492ba54e4d3dc6f15b25905e35d8711b1. Fase 7 technische mijlpaal bereikt, pilot en prestatiebesluit nog open.

## Gecontroleerde nulmeting
main 8330f9ae8fcde862423e1caff89aff849b1a43eb, tree 9f70f6c00eaf479ede49ff45e6613e9e897eacaa. App 5.7.0; Core 1.5.0 op 25706c975e82766f9e91d6627a750aca8a125cde, prefix cpt, datapad crypto-portfolio.pwa-core-v1.json, bestaande payloadvalidator. Geen open PR bij start. [Tests #1207](https://github.com/Gertjun/Cryptotracker/actions/runs/46840746143): daadwerkelijk volledige job, 92/92 Node, 350 browser geslaagd, 44 overgeslagen, nul failures; quick job bewust overgeslagen. [Core #1055](https://github.com/Gertjun/Cryptotracker/actions/runs/46840745852) pin/precache groen (21 Core/46 statische entries). [Pages #168](https://github.com/Gertjun/Cryptotracker/actions/runs/46840743086) geslaagd. Acht fysieke v5.7.0-proeven eerder door opdrachtgever bevestigd; geen nieuw fysiek bewijs voor harmonisatie. Geen SyncData/werkelijke portefeuille benaderd. README/CHANGELOG bevatten nog oudere acceptatiestatussen; actuele bewijsregistratie hier, later gecontroleerde doc-harmonisatie zonder release.

| WP | Reeds aanwezige dekking / volgende verificatie |
|---|---|
| 8.1 | Core 1.5.0 en validator; vergelijk contracten 1.6.0, upgrade alleen na pilotpoort |
| 8.2 | sync-mutation-status.spec KT01–07 inclusief twee versleutelde kluizen; bewaak adminUpdated, opslagfouten, kasconflicten, tellingen. Gedeelde adoptie na pilot |
| 8.3 | a11y.spec zes thema’s, Automatisch; mobile-layout.spec W63/W68 en v5.2.1 kleurregressie. Behoud themakeuzes en resultaatkleuren, vergelijk tokens zonder onnodige vervanging |
| 8.4 | a11y en mobile-layout privacy, uitleg, marker/hover; audit zichtbare en toegankelijke waarden in alle grafiekmodi/zoom |
| 8.5 | calc.spec WV01–03 absolute winst/verlies, % per munt en totaal, volle lijnen, valuta, nuldoorgang, cashflow en privacy. Behoud alle modi, ontbrekende koersen en bestaande referenties |
| 8.6 | Eigen app.js/index.html en Core legacy-adapter/runtime; inventariseer dubbele functies, verwijder uitsluitend bewezen equivalentie. Geen wijziging gedeelde Core in app |
| 8.7 | 8 financiële modules, 92 Node-referenties en return-recovery/specs; vergelijk exact baseline/candidate met synthetische kasstromen, incomplete historie, FIFO, risico, herstel en WV |
| 8.8 | phase7-performance.spec W67 volledige/indexwaardering, W50 cache/wachtrij/offline; vergelijk hetzelfde profiel, >=5 metingen, medianen/spreiding/netwerk. >10% review |
| 8.9 | 8 v5.7.0-proeven nulmeting; expliciete eind-CI op actuele head, fysieke gewijzigde routes W49/W55, documentatie en akkoord vóór release |

## Behoudsreferenties (Git blob SHA-1, geen gegevens)
- app.js 640850f78af1d65513df1c157d01c591c5268617
- index.html ea97ee233aedafd2efee43b138253290e04cd04b
- js/financial-alerts.js 0e4a641b26438ebd2fe6a4cd21249ddae89c7c3f
- js/financial-cash.js 904d9454aed72e4119070364b054f78a5ef0a597
- js/financial-fifo.js 829cd268e26218f5336419a8d46825550e91ba60
- js/financial-performance.js 8e04b0dfda3fe588c3efa74bd91b9a6d02e961a6
- js/financial-reporting.js 72e62a73bb3813770742d5846a0a934ddbf75625
- js/financial-risk.js 3d690a35aa77f51c8b7b88b3808c6314edf202ad
- js/financial-validation.js 6282e7c32181b576c2edd3cc6872ac08b5fafc1c
- js/financial-valuation.js 727ab91e30329a513150062be718d480fbe32e5c
- js/payload-validation.js 1a3b34f8839efa434232404dbe6ab8c3cafadf55

## Werkwijze
Volg CLAUDE.md D75/D85: concept-PR lichte syntax/Node, volledige CI bij technische bundel/acceptatie. Documentatie-only geen afzonderlijke volledige run. Geen automatische Core-upgrade, geen schema, financiële semantiek, ID/mod, ledger, passkeys, opslagprefix of syncpad veranderen. Eerst gerichte audit WP8.3–8.7; niet herimplementeren wat al bewezen equivalent is. Geen 44 overgeslagen proeven als geslaagd registreren; bestaande skipredenen bij eindvalidatie beoordelen. Geen merge/publicatie. Nulmeting is nog geen pakketacceptatie.

## Eerste auditbundel

[Equivalentieaudit](WP8-EQUIVALENTIE-AUDIT.md): WP8.3–8.7 bronvergelijking, reeds bestaand bewijs en behoudsbesluiten. Nieuwe gerichte browserproeven voor alle vijf grafiekmodi (normaal/zoom, privé, ARIA, markers en assen) en absolute winst/verlies met drie presentatievaluta’s, ontbrekende waarde en gerealiseerd resultaat. WP8.7 byte-identiek rekenmodule-/validatorcontract in bestaande Node-suite. Geen productwijziging. #1208 lichte concept-PR job groen; volledige job en Core #1056 overgeslagen conform D75, niet als nieuw volledig bewijs tellen. Nieuwe bundel eerst syntax/Node, daarna volledige CI op actuele head conform D75/D85. Geen productiegegevens, merge of publicatie.

## CI #1210 – triage privacy/zoom

[Tests #1210](https://github.com/Gertjun/Cryptotracker/actions/runs/47094392565) exact a06741c0bb10173bab3ec3d18f077ef53a002ad9: 93/93 Node, 353 browser geslaagd, 1 gefaald, 44 skipped; [Core #1058](https://github.com/Gertjun/Cryptotracker/actions/runs/47094392586) groen. WP8.5 valutaproeven beide profielen en WP8.4 laptop groen. Telefoon WP8.4 faalt (ook retry) bij #zoom niet aanwezig na gewone klik Vergroten, na focus/Home en privacyasserties. Bron: pfHover wijzigt hero bij focus en herstelt oorspronkelijke HTML bij blur; op smal scherm kan dat de vergrotingsknop verplaatsen tijdens de klik. Dit is een onderbouwde hypothese, nog niet bewezen met een eventtrace. Correctie: in privacy vanaf eerste render geen getallen of percentages in hero, stabiele afgeschermde samenvatting bij hover/focus/reset; tijdstip via grafiekcursor en ARIA, valutakeuze en modusknop behouden, bestaande kwaliteitswaarschuwingen blijven. Nieuwe test controleert geometrie vóór/na grafiekfocus, privacy ook vóór/na zoom en daadwerkelijke klik zonder force. Geen wijziging financiële berekeningen, Core, schema of sync. Oorspronkelijke privacyasserties behouden. Geen claim op volledige DOM-geheimhouding (overige schermen blijven bestaande CSS-maskering). Fysieke telefoonproef open; huidige telefoonprofiel is Chromium-emulatie, geen Safari. Volledige CI opnieuw vereist.

## CI #1211 en WP8.8

CI #1211 op 5b4c59a9f89f0e4c39b991599bf57eb1838e119b, tree ea423e50aad0eb417090dbd924f8ab07455c3bad: [Tests](https://github.com/Gertjun/Cryptotracker/actions/runs/47095504526) 93/93 Node, 354 browser geslaagd, 44 profielafhankelijke skips, 0 failures; WP8.4 en WP8.5 beide profielen groen, [Core #1059](https://github.com/Gertjun/Cryptotracker/actions/runs/47095504533) groen. WP8.3/4/5/7 technisch binnen huidige scope; 4/9. Oorzaakhypothese bij privacyfocus ondersteund door geslaagde regressie en geometriecontrole; geen onafhankelijk eventtrace-bewijs. Bestaande financiële rekenmodules en validator byte-identiek. Telefoonprofiel Chromium, niet native Safari. WP8.1/2/6 blijven pilotafhankelijk of open voor equivalentie; WP8.8/9 open.

WP8.8 vergelijking exact main 8330f9ae8fcde862423e1caff89aff849b1a43eb en kandidaat; 40/600 transacties, 4/8 munten, vaste synthetische koersen en historie/cashflow/verkopen, vijf afwisselende runs per variant/profiel in één geïsoleerde worker na volledige bestaande suite. Verse browsercontext, legacy-testmodus met synthetische lokale gegevens (geen Core-vault-decryptie), serviceworkers geblokkeerd, alleen lokale server en bekende API-mocks; externe verzoeken gemeten, andere geblokkeerd. Start tot grafiek, actuele waardering, 30d-reeks, warm render, zoom, transactielijst/filter, DOM en verzoekaantallen; exacte SHA256-equivalentie van berekende financiële samenvatting en historische reeks en transacties, geldige complete waardering en filteraantal. Volledige app-shell in synthetische legacy-testmodus, niet volledige versleutelde PWA cold/warm startup, native Safari/heap of fysiek. Geen >10%-regressie stilzwijgend accepteren; geen extra netwerkverzoeken zonder beoordeling. Apart benchmarkconfig, alleen fase-8-branch extra workflowstap; bestaande volledige suite en Core-job behouden. Geen productwijziging in deze bundel. CI vereist.

## CI #1212 – prestatiemeting triage

[Tests #1212](https://github.com/Gertjun/Cryptotracker/actions/runs/47096923458) op d55d64065932d87293f72d9e41b2c0f23478c692: bestaande volledige suite groen (93/93 Node, 354 browser geslaagd, 44 skips), Core #1060 groen. Afzonderlijke benchmark beide profielen na exact 180 s timeout; geen WP8.8-cijfers. Cleanup context.close maskeerde de precieze wachtlocatie; geen bewezen productregressie en oorzaak van timeout onbekend. Nieuwe bundel splitst kleine/grote dataset in vier onafhankelijke tests (2 profielen), houdt 5 paren per scenario, vaste baseline, dataset en volledige equivalentieasserties; iedere laad-/wachtroute begrensd, sample/stage-logging, synthetische foutdiagnostiek, trace en cleanup die de oorspronkelijke fout bewaart. Geen louter verlengde timeout of verminderde meetherhalingen. Volledige bestaande suite blijft verplicht. Geen productwijziging.

## CI #1213 – fixtureoorzaak bewezen

[CI #1213](https://github.com/Gertjun/Cryptotracker/actions/runs/47098984293) exact 37ac978582fb4cf2623feb534136c812dbcb70b0: 93/93 Node, 354 browser geslaagd, 44 skips; twee benchmarks 40 transacties groen, twee 600 transacties gefaald. Diagnostiek toont herstelblokkade 'Transactie 46 · verkoopkosten' vóór eerste grafiek op oorspronkelijke baseline in beide profielen. Bron: vaste €0,01 bij 0,1 goedkope munt overschrijdt verkoopopbrengst. Geen productfout; validator blijft ongewijzigd. Fixture als apart herbruikbaar bestand, alleen ongeldige synthetische verkoopkosten begrensd tot helft opbrengst; geldige bedragen behouden. Vooraf de echte backupValidationError plus synthetische kas- en hoeveelheidscontrole; drie nieuwe Node-proeven inclusief negatieve fee-case, geen browser nodig om dezelfde fixturefout te vinden. Volledige benchmarkcriteria en vijf paren per scenario behouden. 40-recordmetingen #1213: telefoon startup 225,20→217,08ms, laptop 240,92→242,17ms; beide financiële digest a4991f81367b08aeaac442153ddc932753d8d9d0ad142cb993ded0eca836aee0 gelijk; 705 punten, 35 requests/1 gemockt extern, geen extra acties. Laptop filter 3→4ms review, telefoon geen signaal. WP8.8 blijft open. Geen productcode, pin, schema of financiële modulewijziging.

## WP8.1 – officiële Core-adoptie

[CI #1214](https://github.com/Gertjun/Cryptotracker/actions/runs/47102494099) en [Core #1062](https://github.com/Gertjun/Cryptotracker/actions/runs/47102494062) op 5f306fa3db1f5ae850bf6f120a76b241b872b37e: 96/96 Node, 354 browserproeven geslaagd, 44 profielskips, 4/4 benchmarks. Beide financiële digests gelijk; kleine filters +1 ms ter beoordeling. Officiële Core 1.6.0 op 3cddf39ff1e145e9b6134449ab55f199d6a1c259: vijf gewijzigde bestanden, zestien bestaande identiek volgens Git-blobvergelijking. Kandidaat 5.8.0, app/config/cache consistent, manifest en lock van officiële release. Eigen runtime, legacy-adapter, payloadvalidator, financiële modules, opslagprefix, syncpad en schema blijven ongewijzigd. Bestaande app-specifieke synchronisatiedialoog en administratieve mutatietijd behouden; gedeelde shell niet mechanisch ingeschakeld. Volledige CI en beoordeling van WP8.2/6/8/9 blijven nodig, geen fysieke acceptatie. Lokale git ls-remote faalt op DNS; onafhankelijke CI noodzakelijk. Geen merge of publicatie.
