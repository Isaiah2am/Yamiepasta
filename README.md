# Yamiepasta

## Stap 1 – Menu, accounts en schermen per rol

Iedereen kan zonder account het menu bekijken. Bij elk gerecht en drankje zie je een korte beschrijving en de prijs. Kies Pasta of Drinken om die groep te bekijken. Met Alles zie je weer de hele kaart.

## Lokaal starten

Gebruik Node.js 24. Open de terminal in de projectmap en start de website met `node server.js`. Laat de terminal open en ga naar [het menu](http://127.0.0.1:3000/). Ook het openbare menu gebruikt nu de database en heeft de server nodig.

## Bestandsindeling

De menupagina, de inlogvensters en de opmaak van een gerecht staan in `html/index.html`. De pagina's van de eigenaar, keuken en bezorger staan in `html/eigenaar.html`, `html/keuken.html` en `html/bezorger.html`. De kleuren en afmetingen van alle pagina's staan in `css/style.css`.

De map `js/` bevat de scripts voor de website. In `images/` staat het pictogram voor gerechten zonder foto. De server en de lokale database staan in de hoofdmap.

## Menu beheren

De eigenaar kiest Gerecht toevoegen en vult de naam, categorie, prijs en eventueel een beschrijving in. Met Aanpassen kun je die gegevens later wijzigen. Met Uitzetten verdwijnt een gerecht van de kaart, maar het blijft in het beheer staan. Kies Aanzetten om het weer te tonen.

Bij een gerecht kun je een JPG, PNG of WebP van maximaal 10 MB kiezen. Je ziet eerst een voorbeeld. Na Opslaan staat de foto op het menu. Je kunt later een andere foto kiezen of Foto verwijderen aanvinken. Zonder foto verschijnt het standaardpictogram.

De website bewaart de wijzigingen en de verkleinde foto's in de lokale database. Een open menupagina controleert elke twee seconden of er iets is veranderd.

Zolang er geen eigenaar is, toont de terminal bij het starten ook een privélink. Open die zelf om het eigenaarsaccount te maken. Deel de link niet. Na een herstart werkt alleen de nieuwste link.

## Accounts

- Klanten kiezen Account maken, vullen hun naam, e-mailadres en een wachtwoord van minstens 12 tekens in en loggen daarna in.
- De eigenaar logt in en kiest Medewerker toevoegen. Daar kiest de eigenaar de rol Keuken of Bezorger.
- Medewerkers loggen in met het account dat de eigenaar voor hen heeft gemaakt. Ze zien hun naam en rol. De werkoverzichten volgen later.

Na het inloggen opent je eigen scherm. Klanten zien het menu op /klant. Op /eigenaar kan de eigenaar medewerkers toevoegen. De keuken ziet /keuken en bezorgers zien /bezorger. Hun overzichten zijn nog leeg. Via Mijn scherm kom je vanaf het openbare menu terug bij je werkoverzicht.

De server controleert bij elk bezoek aan een van deze vier adressen je rol. Open je een scherm van een andere rol, dan zie je “Hier mag je niet komen.”

Je blijft na het verversen ingelogd tot je uitlogt of de sessie na 24 uur verloopt. De lokale database bewaart een hash met een eigen willekeurige salt per wachtwoord. De database blijft buiten Git.

## Datamodel

De website bewaart de gegevens in drie tabellen in SQLite. De lijn laat zien hoe een account en de bijbehorende inlogsessies met elkaar verbonden zijn.

```mermaid
erDiagram
    users ||--o{ sessions : "heeft"
    users {
        INTEGER id PK "Gebruikersnummer"
        TEXT name "Naam"
        TEXT email UK "E-mailadres"
        TEXT role "Klant, eigenaar, keuken of bezorger"
        TEXT salt "Willekeurige waarde per wachtwoord"
        BLOB hash "Wachtwoordhash"
    }
    sessions {
        TEXT token PK "Hash van de sessiecode"
        INTEGER userId FK "Verwijst naar users.id"
        INTEGER expires "Tijdstip waarop de sessie verloopt"
    }
    dishes {
        INTEGER id PK "Gerechtnummer"
        TEXT category "Pasta of drinken"
        TEXT name "Naam"
        TEXT description "Beschrijving"
        INTEGER cents "Prijs in centen"
        INTEGER active "1 is zichtbaar, 0 is verborgen"
        BLOB photo "Optionele foto"
        TEXT photoKey UK "Unieke sleutel voor de foto"
    }
```

**Gebruikers en sessies**
Een gebruiker kan nul, een of meerdere sessies hebben. Als Sara op haar telefoon en laptop inlogt, staan er twee sessies met hetzelfde gebruikersnummer. Het veld `sessions.userId` verwijst naar `users.id`.

**Gerechten en groepen**
Elk gerecht hoort bij een groep. De groep staat in het veld `category` van het gerecht. Zo kan de website alle pasta's bij elkaar tonen. De eigenaar mag gerechten beheren op basis van de rol in het account. De database houdt niet bij wie een gerecht heeft toegevoegd. Daarom staat er geen lijn tussen gebruikers en gerechten.

**Legenda**
PK is de unieke sleutel van een rij. FK verwijst naar een rij in een andere tabel. UK betekent dat een ingevulde waarde uniek moet zijn.
