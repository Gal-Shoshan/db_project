CREATE TABLE `DBWorkshop`.`RejectedTradePair` (
  `OrderID` INT NOT NULL,
  `OfferID` INT NOT NULL,
  PRIMARY KEY (`OrderID`, `OfferID`),
  INDEX `fk_RejectedTradePair_2_idx` (`OfferID` ASC) VISIBLE,

  CONSTRAINT `fk_RejectedTradePair_1`
    FOREIGN KEY (`OrderID`)
    REFERENCES `DBWorkshop`.`TradeOffer` (`TradeOfferID`)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,

  CONSTRAINT `fk_RejectedTradePair_2`
    FOREIGN KEY (`OfferID`)
    REFERENCES `DBWorkshop`.`TradeOffer` (`TradeOfferID`)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT
);
