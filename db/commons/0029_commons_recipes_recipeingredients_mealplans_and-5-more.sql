-- From commons 1.22.1: Recipes, RecipeIngredients, MealPlans, PlannedMeals, PantryItems, ShoppingLists, ShoppingListItems, FoodLog. Edit before applying if this app needs something different.

-- Recipes (Food). Left out until their tables are added: UserID, CuisineID
CREATE TABLE IF NOT EXISTS Recipes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name TEXT NOT NULL,
  Description TEXT,
  MealType TEXT,
  Servings DECIMAL(5,1),
  PrepMinutes INTEGER,
  CookMinutes INTEGER,
  Instructions TEXT,
  SourceURL TEXT,
  ImageURL TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Recipes_Key ON Recipes(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Recipes_TrashedAt ON Recipes(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Recipes_updated AFTER UPDATE ON Recipes FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Recipes SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- RecipeIngredients (Food). Left out until their tables are added: FoodID
CREATE TABLE IF NOT EXISTS RecipeIngredients (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  RecipeID INTEGER NOT NULL REFERENCES Recipes(ID),
  Name TEXT NOT NULL,
  Quantity DECIMAL(8,3),
  Unit TEXT,
  Notes TEXT,
  SortOrder INTEGER NOT NULL,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_RecipeIngredients_Key ON RecipeIngredients(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_RecipeIngredients_RecipeID ON RecipeIngredients(RecipeID);
CREATE INDEX IF NOT EXISTS ix_RecipeIngredients_TrashedAt ON RecipeIngredients(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_RecipeIngredients_updated AFTER UPDATE ON RecipeIngredients FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE RecipeIngredients SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- MealPlans (Meal Planning). Left out until their tables are added: UserID
CREATE TABLE IF NOT EXISTS MealPlans (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name TEXT NOT NULL,
  StartDate TEXT NOT NULL,
  EndDate TEXT NOT NULL,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (EndDate >= StartDate)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_MealPlans_Key ON MealPlans(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_MealPlans_TrashedAt ON MealPlans(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_MealPlans_updated AFTER UPDATE ON MealPlans FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE MealPlans SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- PlannedMeals (Meal Planning). Left out until their tables are added: FoodID
CREATE TABLE IF NOT EXISTS PlannedMeals (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  MealPlanID INTEGER NOT NULL REFERENCES MealPlans(ID),
  MealDate TEXT NOT NULL,
  MealType TEXT NOT NULL,
  RecipeID INTEGER REFERENCES Recipes(ID),
  Name TEXT,
  Servings DECIMAL(5,1),
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_PlannedMeals_Key ON PlannedMeals(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_PlannedMeals_MealPlanID ON PlannedMeals(MealPlanID);
CREATE INDEX IF NOT EXISTS ix_PlannedMeals_RecipeID ON PlannedMeals(RecipeID);
CREATE INDEX IF NOT EXISTS ix_PlannedMeals_TrashedAt ON PlannedMeals(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_PlannedMeals_updated AFTER UPDATE ON PlannedMeals FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE PlannedMeals SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- PantryItems (Meal Planning). Left out until their tables are added: UserID, FoodID
CREATE TABLE IF NOT EXISTS PantryItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name TEXT NOT NULL,
  Quantity DECIMAL(10,2),
  Unit TEXT,
  Location TEXT,
  PurchasedDate TEXT,
  ExpirationDate TEXT,
  LowStockThreshold DECIMAL(10,2),
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_PantryItems_Key ON PantryItems(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_PantryItems_TrashedAt ON PantryItems(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_PantryItems_updated AFTER UPDATE ON PantryItems FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE PantryItems SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- ShoppingLists (Meal Planning). Left out until their tables are added: UserID, EstablishmentID
CREATE TABLE IF NOT EXISTS ShoppingLists (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name TEXT NOT NULL,
  MealPlanID INTEGER REFERENCES MealPlans(ID),
  Status TEXT NOT NULL DEFAULT 'Active',
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_ShoppingLists_Key ON ShoppingLists(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_ShoppingLists_MealPlanID ON ShoppingLists(MealPlanID);
CREATE INDEX IF NOT EXISTS ix_ShoppingLists_TrashedAt ON ShoppingLists(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_ShoppingLists_updated AFTER UPDATE ON ShoppingLists FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE ShoppingLists SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- ShoppingListItems (Meal Planning). Left out until their tables are added: FoodID
CREATE TABLE IF NOT EXISTS ShoppingListItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ShoppingListID INTEGER NOT NULL REFERENCES ShoppingLists(ID),
  Name TEXT NOT NULL,
  Quantity DECIMAL(10,2),
  Unit TEXT,
  Aisle TEXT,
  IsChecked BOOLEAN NOT NULL DEFAULT 0 CHECK (IsChecked IN (0, 1)),
  EstimatedPrice DECIMAL(8,2),
  SortOrder INTEGER,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_ShoppingListItems_Key ON ShoppingListItems(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_ShoppingListItems_ShoppingListID ON ShoppingListItems(ShoppingListID);
CREATE INDEX IF NOT EXISTS ix_ShoppingListItems_TrashedAt ON ShoppingListItems(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_ShoppingListItems_updated AFTER UPDATE ON ShoppingListItems FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE ShoppingListItems SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- FoodLog (Health). Left out until their tables are added: UserID, FoodID, EstablishmentID
CREATE TABLE IF NOT EXISTS FoodLog (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  RecipeID INTEGER REFERENCES Recipes(ID),
  Name TEXT NOT NULL,
  MealType TEXT,
  EatenAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  Servings DECIMAL(6,2) NOT NULL DEFAULT 1,
  Calories INTEGER,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_FoodLog_Key ON FoodLog(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_FoodLog_PersonID ON FoodLog(PersonID);
CREATE INDEX IF NOT EXISTS ix_FoodLog_RecipeID ON FoodLog(RecipeID);
CREATE INDEX IF NOT EXISTS ix_FoodLog_TrashedAt ON FoodLog(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_FoodLog_updated AFTER UPDATE ON FoodLog FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE FoodLog SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
