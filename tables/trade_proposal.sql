CREATE TABLE `DBWorkshop`.`TradeProposal` (
  `ProposalID` CHAR(36) NOT NULL,
  `ProposalNumber` INT NOT NULL AUTO_INCREMENT,
  `ProductID` INT NOT NULL,
  `OrderID` INT NOT NULL,
  `OfferID` INT NOT NULL,
  `ImporterID` INT NOT NULL,
  `ExporterID` INT NOT NULL,
  `Amount` INT NOT NULL,
  `Status` ENUM('proposed', 'approved', 'rejected', 'expired') NOT NULL,
  `ImporterApproved` BOOLEAN NOT NULL DEFAULT FALSE,
  `ExporterApproved` BOOLEAN NOT NULL DEFAULT FALSE,
  `RejectedBy` INT NULL,
  `CreatedAt` DATETIME(3) NOT NULL,
  `ExpiresAt` DATETIME(3) NOT NULL,
  `ResolvedAt` DATETIME(3) NULL,
  PRIMARY KEY (`ProposalID`),
  UNIQUE INDEX `ProposalNumber_UNIQUE` (`ProposalNumber` ASC) VISIBLE,
  INDEX `fk_TradeProposal_1_idx` (`ProductID` ASC) VISIBLE,
  INDEX `fk_TradeProposal_2_idx` (`OrderID` ASC) VISIBLE,
  INDEX `fk_TradeProposal_3_idx` (`OfferID` ASC) VISIBLE,
  INDEX `fk_TradeProposal_4_idx` (`ImporterID` ASC) VISIBLE,
  INDEX `fk_TradeProposal_5_idx` (`ExporterID` ASC) VISIBLE,
  INDEX `index7` (`Status` ASC, `ExpiresAt` ASC) VISIBLE,
  INDEX `index8` (`CreatedAt` ASC) VISIBLE,

  CONSTRAINT `fk_TradeProposal_1`
    FOREIGN KEY (`ProductID`)
    REFERENCES `DBWorkshop`.`Products` (`ProductID`)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,

  CONSTRAINT `fk_TradeProposal_2`
    FOREIGN KEY (`OrderID`)
    REFERENCES `DBWorkshop`.`TradeOffer` (`TradeOfferID`)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,

  CONSTRAINT `fk_TradeProposal_3`
    FOREIGN KEY (`OfferID`)
    REFERENCES `DBWorkshop`.`TradeOffer` (`TradeOfferID`)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,

  CONSTRAINT `fk_TradeProposal_4`
    FOREIGN KEY (`ImporterID`)
    REFERENCES `DBWorkshop`.`Countries` (`CountryID`)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,

  CONSTRAINT `fk_TradeProposal_5`
    FOREIGN KEY (`ExporterID`)
    REFERENCES `DBWorkshop`.`Countries` (`CountryID`)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT
);
