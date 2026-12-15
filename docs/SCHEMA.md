# Database schema

The `DBWorkshop` MySQL database holds two kinds of data. The first is yearly food data per country, loaded from the CSV files in `tables/`: population, calories, food waste, imports and production.

The second is the app's own trading data: the import orders and export offers countries place, the deals the matcher proposes between them, the trades both sides approved, and each country's password hash.

The diagram shows every table with its keys and a few columns that explain it. PK is a primary key, FK a foreign key and UK a unique key. A table with two PK columns has a primary key made of both.

```mermaid
erDiagram
    Countries {
        int CountryID PK
        string CountryName
    }
    Products {
        int ProductID PK
        string ProductName
    }
    Population {
        int CountryID PK, FK
        year Year PK
        float Population_thousands "Population (thousands)"
    }
    DailyCaloriesPerCapita {
        int CountryID PK, FK
        year Year PK
        float kcal_per_capita "kcal/capita"
    }
    FoodWaste {
        int CountryID PK, FK
        year Year PK
        float Amount
    }
    Imports {
        int CountryID PK, FK
        int ProductID PK, FK
        year Year PK
        float Amount_tonnes "Amount (tonnes)"
    }
    Production {
        int CountryID PK, FK
        int ProductID PK, FK
        year Year PK
        float Produced_tonnes "Produced (tonnes)"
    }
    TradeOffer {
        int TradeOfferID PK "an order or an offer"
        int ImporterId FK "set for an order"
        int ExporterID FK "set for an offer"
        int ProductId FK
        int Amount
    }
    TradeOfferQueue {
        int TradeOfferID PK, FK
        int QueuePosition
        datetime CreatedAt
        datetime CancelledAt "null while not cancelled"
    }
    TradeProposal {
        char ProposalID PK "a deal"
        int ProposalNumber UK
        int OrderID FK
        int OfferID FK
        int ImporterID FK
        int ExporterID FK
        int ProductID FK
        int Amount
        enum Status "proposed, approved, rejected, expired"
        datetime ExpiresAt
    }
    TradeHistory {
        int id PK
        int ImporterID FK "UK with ExporterID and ProductID"
        int ExporterID FK
        int ProductID FK
        int Amount
    }
    RejectedTradePair {
        int OrderID PK, FK
        int OfferID PK, FK
    }
    CountryPassword {
        int CountryID PK, FK
        string PasswordHash
    }

    Countries ||--o{ Population : "per year"
    Countries ||--o{ DailyCaloriesPerCapita : "per year"
    Countries ||--o{ FoodWaste : "per year"
    Countries ||--o{ Imports : "imports"
    Products ||--o{ Imports : "imported"
    Countries ||--o{ Production : "produces"
    Products ||--o{ Production : "produced"
    Countries ||--o{ TradeOffer : "orders or offers"
    Products ||--o{ TradeOffer : "of product"
    TradeOffer ||--o| TradeOfferQueue : "queued as"
    TradeOffer ||--o{ TradeProposal : "order or offer in"
    Countries ||--o{ TradeProposal : "importer or exporter"
    Products ||--o{ TradeProposal : "of product"
    TradeOffer ||--o{ RejectedTradePair : "order or offer in"
    Countries ||--o{ TradeHistory : "importer or exporter"
    Products ||--o{ TradeHistory : "of product"
    Countries ||--o| CountryPassword : "signs in with"
```

Notes on the diagram:

- Columns whose real names hold spaces or a slash are written with `_`. The real name is in quotes next to them.
- A line marked "importer or exporter" or "order or offer" stands for two foreign keys, one for each side.

| Table | What it stores | Origin |
| --- | --- | --- |
| `Countries` | The countries, by id and name. | Original |
| `Products` | The food products, by id and name. | Original |
| `Population` | Each country's population per year. | Original |
| `DailyCaloriesPerCapita` | Each country's daily calories per person, per year. | Original |
| `FoodWaste` | Each country's food waste per year. | Original |
| `Imports` | How much of each product a country imported each year. | Original |
| `Production` | How much of each product a country produced each year. | Original |
| `TradeOffer` | The orders and offers. A row with `ImporterId` set is an import order, and one with `ExporterID` set is an export offer. | Original, filled by the app |
| `TradeHistory` | The total each importer has received from each exporter of each product, from approved deals. | Original, filled by the app |
| `TradeOfferQueue` | Each order's or offer's place in the queue, when it was placed and when it was cancelled. | Added for the app |
| `TradeProposal` | The deals the matcher proposes between an order and an offer, with both sides' approvals. | Added for the app |
| `RejectedTradePair` | Order and offer pairs whose deal was rejected, so they are never proposed again. | Added for the app |
| `CountryPassword` | Each country's password, stored as a scrypt hash. | Added for the app |

"Original" tables come from the first database design in `Setup_queries.txt`. The CSV files fill the first seven when the database is created. `TradeOffer` and `TradeHistory` start empty and only the app writes to them. `tables/` also has `trade_offer.csv` and `trade_history.csv`, but nothing loads them. The "Added for the app" tables are in `tables/*.sql`.

How each table is created and loaded, and which queries read and write it, is in [QUERIES.md](QUERIES.md). The server's queries themselves are in [`server_api/src/database/queries.sql`](../server_api/src/database/queries.sql). How the server uses these tables is in [SERVER_API.md](SERVER_API.md).
