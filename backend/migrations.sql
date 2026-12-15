-- Run once against DBWorkshop before starting the application.
-- TradeOffer.TradeOfferID must generate IDs because the API omits the primary key.
ALTER TABLE DBWorkshop.TradeOffer
    MODIFY TradeOfferID INT NOT NULL AUTO_INCREMENT;

-- No user/account table is required. A session is associated directly with a
-- valid CountryID from DBWorkshop.Countries.
