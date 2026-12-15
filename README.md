# Vuoden Tulokas Stand Up -kiertue

Show-pohjainen landing page Vuoden Tulokas Stand Up -kiertueelle.

## Paikallinen ajo

```bash
npm install
cp .env.example .env.local
npm run dev
```

Avaa [http://localhost:3000](http://localhost:3000).

Tuotantobuild:

```bash
npm run build
npm start
```

## Sisällön muokkaus (Google Sheets)

Muokattavat tekstit, keikat ja arvostelut tulevat Google Sheetistä. Koomikoiden biot, kuvat ja linkit pysyvät koodissa (`src/data/comedians.ts`) — ne tulevat eri kautta.

**Sheet:** [Vuoden Tulokas — sivuston tekstit](https://docs.google.com/spreadsheets/d/161_R11bCnYHRPKTPAAfYlj7dz2fDUlt0WoX2DXyTaPI/edit)

| Välilehti | Mitä |
|-----------|------|
| `Site` | Otsikot, tagline, tarina, navigaatio, meta-kuvaus, lipputekstit |
| `Shows` | Keikat: `date`, `dateIso`, `venue`, `city`, `ticketUrl` |
| `Quotes` | Arvostelulainaukset: `text`, `attribution` |

### Jaa sheet lukulinkillä (pakollinen)

Sivusto lukee Sheetin julkisena CSV:nä. Tee kerran:

1. Avaa Sheet → **Jaa**
2. Yleinen käyttöoikeus → **Linkin saaneet voivat katsella**
3. Kopioi Sheet-ID `.env.local` / Netlify env -muuttujaan `GOOGLE_SHEETS_ID`

Ilman jakoa sivusto käyttää `src/data/`-fallbackeja.

### Muokkaajalle

1. Muokkaa soluja Sheetissä (älä vaihda `Site`-välilehden `key`-sarakkeen arvoja).
2. Tallennus on automaattinen.
3. Nettisivu päivittää sisällön noin minuutin välein (`revalidate = 60`).

Uusi keikka: lisää rivi `Shows`-välilehdelle.  
Uusi arvostelu: lisää rivi `Quotes`-välilehdelle.  
Tyhjä solu `Site`-välilehdellä säilyttää sivuston oletustekstin.

### Netlify

Lisää Site configuration → Environment variables:

- `GOOGLE_SHEETS_ID` = `161_R11bCnYHRPKTPAAfYlj7dz2fDUlt0WoX2DXyTaPI`
- `ANALYTICS_PASSWORD` = salasana tilastosivulle `/tilastot` (pakollinen, jotta sivu aukeaa)
- `DISCORD_WEBHOOK_URL` = Discord-kanavan webhook-URL (valinnainen ilmoitus käynneistä ja klikeistä)
- `DISCORD_MENTION` = valinnainen maininta, esim. `<@DISCORD_USER_ID>`
- `DISCORD_NOTIFICATIONS` = `false` hiljentää Discord-ilmoitukset, vaikka webhook olisi asetettu
- `RESEND_API_KEY` = Resend API -avain lippuilmoituksiin (keikat ilman lippulinkkiä → „Ilmoita kun liput voi ostaa“)
- `RESEND_FROM_EMAIL` = lähettäjä, esim. `Vuoden Tulokas <ilmoitukset@standuptulokkaat.fi>` (domain verifioitava Resendissä)

Käynnit ja klikit tallentuvat Netlify Blobs -varastoon. Firebase-avaimet ovat vain vanhan käyntilaskurin varalla.

## Lippuilmoitukset

Keikoilla ilman `ticketUrl`-linkkiä näkyy **Ilmoita kun liput voi ostaa**. Käyttäjä jättää sähköpostin; osoite tallennetaan Netlify Blobs -varastoon kyseiselle keikalle. Ajastettu funktio (`ticket-notify-dispatch`, 10 min välein) lukee Shows-sheetin: kun `ticketUrl` täyttyy, odottajille lähtee sähköposti Resendillä.

**Backup:** osoitteet säilyvät Blobs-lokissa myös lähetyksen jälkeen. Ne näkyvät salasanasuojatulla `/tilastot`-sivulla (osio *Lippuilmoitukset*). Discordiin menee sekä uusi ilmoittautuminen (s-posti kentässä) että lähetyshetken s-postilista backupina.

## Tilastot

Avaa sivuston osoite ja lisää polku `/tilastot`, esimerkiksi [https://standuptulokkaat.fi/tilastot](https://standuptulokkaat.fi/tilastot).

Sivu kysyy salasanan (`ANALYTICS_PASSWORD`). Näkymässä on käynnit ja eri kävijät päivittäin, maat ja kaupungit, viimeisimmät käynnit, suosituimmat sivut, klikatut kohteet, koomikot, lippuklikit keikoittain, tulolähteet ja laitteet. Aikaväli on 7 päivää, 30 päivää tai koko aika. Maasuodatin **Vain Suomi** jättää ulkomaat pois (ne ovat usein botteja). Laitteen voi rajata samaan tapaan. **Lataa CSV** vie valitun rajauksen taulukkoon.

Kävijätunniste on salattu tiiviste. IP-osoitetta ei tallenneta. Maa ja kaupunki ovat verkon karkea sijainti.

## Kävijäseuranta (Discord)

Selain lähettää käynnistä ja klikistä lyhyen pyynnön palvelimelle (`/.netlify/functions/site-pulse` ja `site-click`, varalla Nextin `/api`-reitit). Palvelin suodattaa botit, tallentaa tapahtuman ja — jos webhook on asetettu — lähettää Discord-viestin. Webhook-osoite ei ole julkisessa JavaScriptissä. Ilman webhookia tapahtuma tallentuu silti, eikä sivusto kaadu vaikka tallennus epäonnistuisi. Localhostia ei seurata.

1. Discord → kanava → Integrations → Webhooks → New Webhook → kopioi URL  
   tai kopioi `DISCORD_WEBHOOK_URL` yrityskoomikko-sivuston Netlify-envistä
2. Lisää URL tämän sivuston Netlify-enviin (`DISCORD_WEBHOOK_URL`) ja `.env.local`-tiedostoon
3. Aseta `ANALYTICS_PASSWORD`, jotta `/tilastot` aukeaa
4. Pushaa / triggeröi Netlify-deploy
5. Avaa live-sivusto (ei localhost). Discordiin tulee ilmoitus, jos webhook on käytössä, ja `/tilastot` näyttää käynnit

## Koodissa pysyvä sisältö

| Tiedosto | Mitä |
|----------|------|
| `src/data/comedians.ts` | Koomikot, oletusbiot ja some. Esittelyteksti, kuva ja videolinkit täydentyvät StandUppAppin kiertueelta «Kuvat ja markkinointi», kun julkaisu on päällä. |
| `src/data/tour.ts` | Kuvat / polut (posteri, logo, teaser-kuva) |
| `src/data/siteCopy.ts`, `shows.ts`, `quotes.ts` | Fallbackit jos Sheet ei ole saatavilla |

Brand-kuvat: `public/tour-poster.jpg`, `public/tour-logo.jpg`, `public/harri-muikkula.jpg`.

## Stack

Next.js (App Router) + TypeScript + CSS Modules. Sisältö Google Sheetsistä. Netlify-hostaus.
