const express = require("express");
const router = express.Router();
const recipeController = require("../controllers/recipeController");
const authenticateJWT = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");

// Semua route resep memerlukan autentikasi
router.use(authenticateJWT);

// Rute CRUD resep
router.get("/", recipeController.getAllRecipes);
router.get("/:id", recipeController.getRecipeById);
router.post("/", upload.single("image"), recipeController.createRecipe);
router.put("/:id", upload.single("image"), recipeController.updateRecipe);
router.delete("/:id", recipeController.deleteRecipe);

module.exports = router;
