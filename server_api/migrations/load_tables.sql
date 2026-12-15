LOAD DATA INFILE '/csv/tables/countries.csv'
  INTO TABLE `DBWorkshop`.`Countries`
  CHARACTER SET utf8mb4
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
  LINES TERMINATED BY '\r\n'
  IGNORE 1 LINES
  (`CountryID`, `CountryName`);

LOAD DATA INFILE '/csv/tables/products.csv'
  INTO TABLE `DBWorkshop`.`Products`
  CHARACTER SET utf8mb4
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
  LINES TERMINATED BY '\r\n'
  IGNORE 1 LINES
  (`ProductID`, `ProductName`);

LOAD DATA INFILE '/csv/tables/population.csv'
  INTO TABLE `DBWorkshop`.`Population`
  CHARACTER SET utf8mb4
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
  LINES TERMINATED BY '\r\n'
  IGNORE 1 LINES
  (`CountryID`, `Year`, `Population (thousands)`);

LOAD DATA INFILE '/csv/tables/calories_per_capita_per_day.csv'
  INTO TABLE `DBWorkshop`.`DailyCaloriesPerCapita`
  CHARACTER SET utf8mb4
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
  LINES TERMINATED BY '\r\n'
  IGNORE 1 LINES
  (`CountryID`, `Year`, `kcal/capita`);

LOAD DATA INFILE '/csv/tables/food_waste.csv'
  INTO TABLE `DBWorkshop`.`FoodWaste`
  CHARACTER SET utf8mb4
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
  LINES TERMINATED BY '\r\n'
  IGNORE 1 LINES
  (`CountryID`, `Year`, `Amount`);

LOAD DATA INFILE '/csv/tables/import_filtered.csv'
  INTO TABLE `DBWorkshop`.`Imports`
  CHARACTER SET utf8mb4
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
  LINES TERMINATED BY '\r\n'
  IGNORE 1 LINES
  (`CountryID`, `ProductID`, `Year`, `Amount (tonnes)`);

LOAD DATA INFILE '/csv/tables/production_filtered_cleaned.csv'
  INTO TABLE `DBWorkshop`.`Production`
  CHARACTER SET utf8mb4
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
  LINES TERMINATED BY '\r\n'
  IGNORE 1 LINES
  (`CountryID`, `ProductID`, `Year`, `Produced (tonnes)`);
