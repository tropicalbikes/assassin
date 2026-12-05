# Assassin – idéer og beslutninger

> Samlet fra vores snakke. Afsnittet **Beslutninger** er det, vi er blevet enige om. **Åbne spørgsmål** er det, vi mangler at tage stilling til.

## Kernen

Et spil, hvor man er spion/snigmorder og jager **rigtige spillere i den virkelige verden**. Det er inspireret af Pokémon Go, men i stedet for at finde ting, der ikke er der, finder man andre spillere. Det er også inspireret af det klassiske kortspil, hvor hver spiller har ét bestemt mål.

Det sjove er de skøre situationer, der opstår, når folk dukker op uventede steder for at nakke en, fx forklædt som pizzabud på arbejdspladsen.

## Principper

- Hold det **så simpelt som muligt**.
- **Ingen upgrades, intet pay-to-win.**
- **Kun 18+.**
- **iPhone og Android** fra start.
- **Åben verden med fremmede fra dag 1**. Vi tester først med folk, vi kender.

## Spiltyper

1. **Åben verden:** Spillet kører hele tiden, og spillerne er delt i to hold. Telefonen vibrerer, når en modstander er tæt på, og man vælger selv, om man reagerer. Der er en løbende score.
2. **Ring/target-jagt:** Alle får et nummer. 1 jager 2, 2 jager 3 og så videre. Når man har nakket sit mål, overtager man ens mål. Når der er to tilbage, jager de hinanden, til der kun er én tilbage.
3. **Last man standing:** Et begrænset antal deltagere inden for et område, fx 500×500 m. Området **skrumper**, når der er få tilbage.
4. **Senere:** Capture the flag og andre varianter.

## Tilmelding og oprettelse af spil

- Man tilmelder sig et bestemt spil med starttidspunkt, spiltype og område.
- Spil er **geografisk begrænsede**, så deltagerne er tæt på hinanden.
- **Spillet opretter selv spil** og lærer af, hvad der virker (tidspunkter, steder, spiltyper). Vi kan også oprette spil manuelt.
- Startproblem: med få brugere starter vi med en enkel regel, fx at et spil starter, når 8 personer inden for 2 km har meldt sig til. Den lærende del kommer til, når der er data nok.

## At finde målet

- I spiltyper med ét eller få mål kan man se målet på kortet.
- **Forslag:** en **cirkel** på fx 200 m, som bliver mindre, jo tættere man kommer. Den opdateres hvert par minutter. Den præcise position vises ikke, da det ligger for tæt på stalking.
- Måske ser man målets navn, så man kan spørge sig frem.
- Inden for ~10 m skifter skærmen fra rød til grøn. Målet får også en advarsel med jægerens billede.

## Drab – beslutning

Et drab kræver **alle** tre ting:

1. **Kort afstand via Bluetooth** (~2–3 m) mellem jægerens og målets telefon.
2. **Målets ansigt genkendt af kameraet.** Telefonen laver en ansigtsprofil (tal, ikke et billede), og serveren sammenligner den med målets profilansigt. Intet billede bliver gemt.
3. **Fingeren holdt nede i X sekunder.**

**Telefonen afgør det.** Der er ikke noget at diskutere: siger telefonen nej, tæller det ikke.

Mens fingeren holdes nede, **vibrerer målets telefon**. Målet kan nå at slippe væk ved at komme uden for rækkevidde eller vende ansigtet væk.

Mulig forbedring senere: **Ultra Wideband** på nyere telefoner kan måle præcis afstand og retning.

## Aldersverifikation og identitet – beslutning

- **Ved tilmelding:** **ID scannes i appen** (ikke upload; NFC-chip i pas, hvor det er muligt) + **selfie med live-tjek** + ansigtet sammenlignes med ID-billedet. Alderen læses fra ID'et.
- Det klares af en færdig udbyder (Veriff, Onfido, Signicat eller lignende). Vi gemmer kun "over 18: ja", dato og en reference, hverken ID-billeder eller CPR-nummer.
- Ansigtet fra tjekket bliver kontoens **profilansigt**.
- Pris ca. 5–15 kr. pr. bruger.

### Værn mod lånte konti (en voksen låner ID og ansigt ud til en mindreårig)

| Hvornår | Hvad |
|---|---|
| Tilmelding | ID + ansigt + live-tjek |
| Før hvert spil | Live-tjek |
| Tilfældigt undervejs | Live-tjek ("bekræft dit ansigt inden for 2 min") |
| Efter fx 2 mislykkede drab mod samme mål | Live-tjek på målet |
| Ved hvert vellykket drab | Målets ansigt bliver genkendt |

- Et enkelt mislykket drab kan ikke skelnes fra en forbipasserende eller et dårligt billede. Derfor **udløser** mislykkede forsøg et tjek i stedet for at dømme.
- Fejler et tjek, bliver kontoen sat på **pause og markeret**, ikke udelukket automatisk. Et menneske ser på sagen.
- Den, der låner sin identitet ud, bliver **udelukket for altid**, da kontoen er bundet til ID'et. Det skal stå i brugervilkårene.
- Senere kan vi måske genkende, at det **samme forkerte ansigt** går igen ved mislykkede drab. Det kræver, at vi gemmer ansigtsprofiler af personer, der måske ikke spiller, så det er sat på hold af GDPR-hensyn.

## Snyd og inaktivitet

- **Inaktive spillere:** Står telefonen stille længe, bliver positionen **mere præcis** for jægerne, så man ikke kan "campe". I ring/target-jagten får jægeren et nyt mål, hvis målet har været inaktivt i fx 30–60 min. En stillestående telefon smides ikke ud, for folk sidder fx stille på arbejdet.
- **Falsk GPS-position:** Delvist muligt at opdage. Bluetooth + ansigt ved drab gør det svært at udnytte.
- **Venner, der arbejder sammen** (deler mål, lader sig nakke med vilje): ikke løst endnu.
- **Flere konti** er forhindret af ID-kravet.

## Sikkerhed

- **Sikkert område** omkring ens hjem, hvor man hverken vises eller kan nakkes.
- Positionen deles **kun mens et spil kører**, og kun inden for spillets område.
- Man kan **anmelde og blokere** andre spillere.
- Spilleregler om ikke at gå ind på privat grund o.l. Folk uden for spillet (vagter, politi, naboer) kan misforstå situationen.

## GDPR og jura

- Ansigtsgenkendelse er **biometriske data** og kræver udtrykkeligt samtykke.
- Gem så lidt som muligt: ingen ID-billeder, ingen kamerabilleder, og ansigtsprofiler slettes efter sammenligning.
- Positionsdata skal også behandles forsigtigt.
- **Vi skal have en jurist til at kigge på det før lancering.**

## Teknik (foreløbigt forslag)

- **App:** React Native med Expo, så én kodebase dækker iPhone og Android.
- **Backend:** Supabase eller Firebase til login, positioner, spil og matchning.
- **Ansigtsgenkendelse af personer i kameraet:** indbyggede funktioner på telefonen (Apple Vision / Google ML Kit).
- **Aldersverifikation:** ekstern udbyder (Veriff/Onfido/Signicat).
- **Begrænsning:** Bluetooth i baggrunden er begrænset, især på iPhone. Advarslen inden for 10 m må derfor bygge på GPS via serveren, mens Bluetooth bruges, når appen er åben ved drab.

## Plan

1. **Teknisk test** (i gang): `testapp/` tester, om Bluetooth-afstand og ansigtsgenkendelse virker i praksis. Samtidig: kort tjek med jurist og app-butikkernes regler.
2. **Prototype til venner:** ring/target-jagt i private spil med en kode. Svaret vi får: er det sjovt?
3. **Den rigtige version:** åben verden, ID-verifikation, sikkerhed og automatisk oprettelse af spil.

## Åbne spørgsmål

- [ ] Hvor mange sekunder skal fingeren holdes nede ved et drab?
- [ ] Skal målet kunne **slå igen** under et drabsforsøg, eller kun slippe væk?
- [ ] Er det tilladt at skjule ansigtet hele tiden (maske, tørklæde)? Eller kræver spillereglerne, at ansigtet er synligt?
- [ ] Fri jagt (alle inden for rækkevidde) eller fast mål i åben verden?
- [ ] Hvordan forhindrer vi, at venner arbejder sammen og snyder?
- [ ] Kan man melde sig som "jaget" eller "jæger"?
- [ ] Hvilken spiltype bygger vi først?
- [ ] Navn på appen?
