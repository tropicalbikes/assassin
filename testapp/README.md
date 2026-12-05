# Assassin – testapp (trin 1)

En testapp, der svarer på to spørgsmål, før vi bygger selve spillet:

1. **Kan telefonerne måle afstanden til hinanden pålideligt via Bluetooth?** Også mellem iPhone og Android.
2. **Kan kameraet genkende målets ansigt i virkeligheden?** På afstand, i dårligt lys og fra skæve vinkler.

Appen kombinerer også de to i et **drab**, præcis som vi har designet det:

> Bluetooth-afstand ≤ grænsen **+** målets ansigt genkendt **+** fingeren holdt nede i X sekunder

Mens fingeren holdes nede, **vibrerer målets telefon** og viser en rød advarsel, så målet kan nå at slippe væk.

Alt kører på telefonerne. Der er ingen server, og intet billede bliver sendt eller gemt.

---

## Skærmene

| Skærm | Hvad den gør |
|---|---|
| **Afstand** | Viser andre telefoner med appen og den beregnede afstand. Indeholder "Kalibrér 1 m" og en **måleserie**, hvor I angiver den faktiske afstand, så vi kan se, hvor præcis Bluetooth er. |
| **Ansigter** | Gem et referencebillede af hver testperson, og test bagefter genkendelsen. Viser et lighedstal (0–1) og det udskårne ansigt, som modellen så det. |
| **Drab** | Vælg målets telefon og målets ansigt, peg kameraet på personen og hold knappen nede. |
| **Log** | Alt, der er sket. Kan deles som CSV-fil via mail, AirDrop o.l. |
| **Indstil.** | Afstandsgrænse, holdetid, grænse for ansigtslighed og afstandsberegning. |

---

## Sådan får I appen på telefonerne

Appen bruger Bluetooth og ansigtsgenkendelse, så den kan **ikke** køre i "Expo Go". Den skal bygges som en rigtig app. Det sker i skyen via Expo (EAS), så I behøver ikke Xcode eller Android Studio.

### Det skal I bruge
- En computer med **Node.js** (LTS-versionen fra nodejs.org).
- En gratis konto på **expo.dev**.
- **Kun til iPhone:** en betalt **Apple Developer-konto** (ca. 700 kr./år) på developer.apple.com.

### 1. Hent koden
```bash
git clone https://github.com/tropicalbikes/assassin.git
```
```bash
cd assassin
```
```bash
git checkout claude/keen-wright-cvcqnq
```
```bash
cd testapp
```
```bash
npm install
```

### 2. Log ind hos Expo og opret projektet
```bash
npx eas-cli@latest login
```
```bash
npx eas-cli@latest init
```
(`init` tilføjer et projekt-id til `app.json`. Det er fint.)

### 3a. Android
```bash
npx eas-cli@latest build --profile test --platform android
```
Når bygningen er færdig (10–20 min.), får I et link og en QR-kode. Åbn linket på Android-telefonen, hent APK-filen og installér den. Telefonen spørger, om I vil tillade installation fra ukendte kilder. Det skal I sige ja til.

### 3b. iPhone
Registrér først de iPhones, der skal testes på (én gang pr. telefon):
```bash
npx eas-cli@latest device:create
```
Følg linket på iPhonen og installér profilen. Byg derefter:
```bash
npx eas-cli@latest build --profile test --platform ios
```
EAS spørger efter jeres Apple-login og laver certifikater automatisk. Åbn linket på iPhonen og installér. På iPhonen skal **Udviklertilstand** være slået til: *Indstillinger → Anonymitet og sikkerhed → Udviklertilstand*.

> Hvis I hellere vil have, at Claude står for at bygge, så sig til. Det kræver, at I giver adgang til jeres Expo-konto (en "access token") på en sikker måde.

### Første gang appen åbnes
Sig **ja** til Bluetooth, kamera og (på Android) placering. Placering bruges kun, fordi ældre Android-versioner kræver det for at kunne søge efter Bluetooth.

---

## Testplan

Brug mindst to telefoner, gerne én iPhone og én Android. **Appen skal være åben i forgrunden på begge telefoner.** iPhone udsender kun Bluetooth-signalet, mens appen er åben. Skærmen slukker ikke af sig selv, mens appen er åben.

### Test 1 – Afstand (ca. 20 min.)
1. Åbn **Afstand** på begge telefoner. I bør se hinandens spiller-id (fx `K7QM`) med en afstand.
2. Hold telefonerne præcis **1 meter** fra hinanden og tryk **Kalibrér 1 m**.
3. Lav en **måleserie** for hver afstand: 0,5 · 1 · 2 · 3 · 5 · 10 · 20 m. Vælg den faktiske afstand, tryk *Start måleserie*, vent ca. 20 sekunder, og tryk *Stop*.
4. Gentag nogle af afstandene med noter:
   - `lomme`: telefonen i lommen
   - `taske`: telefonen i en taske
   - `væg`: en væg imellem (fx to rum ved siden af hinanden)
   - `udenfor` / `indenfor`
   - `menneskemængde` (fx i en butik eller kantine)

**Vi vil vide:** Hvor meget svinger tallet? Kan 3 m skelnes fra 6 m? Hvad gør lomme, taske og vægge?

### Test 2 – Ansigter (ca. 20 min.)
1. Åbn **Ansigter**. Gem et referencebillede af hver testperson. Brug frontkameraet som en selfie, i godt lys og med ansigtet lige på.
2. Skift til **bagkameraet** og tryk **Test genkendelse**, mens du peger på den anden person:
   - på 1 · 2 · 3 · 5 m afstand
   - forfra, fra siden og skråt
   - i dårligt lys eller udenfor i mørke
   - med kasket, solbriller eller hætte
   - mens personen går
3. Test også en person, der **ikke** er gemt, fx en ven eller kollega, der giver lov. Så kan vi se, hvor høje tal en fremmed får. Det afgør, hvor grænsen skal ligge.

**Vi vil vide:** Hvor høje tal får den rigtige person? Hvor høje tal får andre? Hvor langt væk virker det?

### Test 3 – Drab (ca. 20 min.)
Person A er jæger, person B er mål. B har appen åben, fx på **Afstand**.
1. A åbner **Drab** og vælger B's telefon-id og B's ansigt.
2. Prøv disse situationer og hold knappen nede:
   - ✅ **Normal:** 2 m fra B, ansigtet synligt. Skal lykkes.
   - ❌ **For langt væk:** 8–10 m. Skal mislykkes.
   - ❌ **Forkert person:** B står i nærheden, men kameraet peger på en anden. Skal mislykkes.
   - ❌ **Gennem en væg:** B er i rummet ved siden af. Skal mislykkes.
   - 🏃 **Flugt:** B mærker vibrationen og løber væk eller vender sig om, mens A holder knappen nede.
3. Mærker B vibrationen og ser den røde advarsel med det samme?

### Efter testen
Gå til **Log** på **alle telefoner** og tryk **Del som CSV**. Send filerne til os, så vi kan se resultaterne sammen. I kan fx lægge dem i en mappe `testdata/` i repoet eller indsætte dem i chatten.

---

## Kendte begrænsninger

- **Bluetooth i baggrunden:** Appen skal være åben på begge telefoner. Det løser vi i den rigtige version, hvor advarslen på 10 m kommer via GPS og server.
- **Ingen server:** Ansigter gemmes kun på den telefon, de blev taget på. Jægeren tager derfor selv referencebilledet af målet. I det rigtige spil kommer målets ansigt fra serveren.
- **Hastighed:** Hvert billede tager typisk 0,5–1,5 sekunder at analysere, afhængigt af telefonen. Under et drab tages der derfor kun et par billeder.
- **Ansigtsmodellen** er en gratis model, som er fin til at teste med. Licensen skal afklares, før den bruges i et rigtigt produkt. Se `assets/models/LICENS.md`.
- **Appen er ikke testet på en rigtig telefon endnu.** Den er bygget og tjekket så langt, det kan lade sig gøre uden en telefon. Der kan være fejl, som først viser sig, når den kører. Skriv det, I ser, så retter vi det.

---

## Teknik (til os selv)

- **Expo SDK 58** / React Native 0.88, TypeScript.
- **Bluetooth:** `react-native-ble-plx` lytter. Udsendelsen sker i vores eget lille modul `modules/ble-advertiser` (Swift/Kotlin). Spiller-id'et ligger i Bluetooth-navnet på iPhone (`ASN-<id>`) og i service data på Android. Under et drab udsendes `<id>><målets id>`.
- **Afstand:** median af RSSI over de seneste sekunder → `10^((RSSI@1m − RSSI) / (10·n))`.
- **Ansigter:** `react-native-fast-tflite` kører tre modeller på telefonen:
  - MediaPipe BlazeFace (afstand + nær) finder ansigter.
  - Ansigtet rettes op efter øjne, næse og mund til 112×112.
  - MobileFaceNet giver en vektor med 192 tal, og cosinus-lighed sammenligner to ansigter.
- Selve ansigtskoden ligger i `src/face/pipeline.ts`. Den er ren TypeScript og er testet mod modellerne på testbilleder: samme person ~0,56–0,98, forskellige personer ≤ ~0,49.
- `ios/` og `android/` genereres af `expo prebuild` og ligger ikke i git.
