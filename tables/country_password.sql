CREATE TABLE `DBWorkshop`.`CountryPassword` (
  `CountryID` INT NOT NULL,
  `PasswordHash` VARCHAR(255) NOT NULL,
  PRIMARY KEY (`CountryID`),

  CONSTRAINT `fk_CountryPassword_1`
    FOREIGN KEY (`CountryID`)
    REFERENCES `DBWorkshop`.`Countries` (`CountryID`)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT
);

INSERT INTO `DBWorkshop`.`CountryPassword` (`CountryID`, `PasswordHash`)
SELECT
  `CountryID`,
  'scrypt$ff97905ef76c55951666164ef121f2ac$ed5f088f8f9932794aa0282b337d5badb571c1680fbc63531006420d6c216cb036ffb2293ff364a6a75899e019a5785c6d7b3c5b5539fa43420e4480d7d0dabd'
FROM `DBWorkshop`.`Countries`;
