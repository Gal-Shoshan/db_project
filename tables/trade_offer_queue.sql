CREATE TABLE `DBWorkshop`.`TradeOfferQueue` (
  `TradeOfferID` INT NOT NULL,
  `QueuePosition` INT NOT NULL,
  `CreatedAt` DATETIME(3) NOT NULL,
  `CancelledAt` DATETIME(3) NULL,
  PRIMARY KEY (`TradeOfferID`),
  INDEX `index2` (`QueuePosition` ASC) VISIBLE,

  CONSTRAINT `fk_TradeOfferQueue_1`
    FOREIGN KEY (`TradeOfferID`)
    REFERENCES `DBWorkshop`.`TradeOffer` (`TradeOfferID`)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT
);
