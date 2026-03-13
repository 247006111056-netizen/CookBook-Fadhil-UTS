const db = require("../config/database");
const fs = require("fs");
const path = require("path");

// Mendapatkan semua resep milik user yang login
exports.getAllRecipes = async (req, res) => {
  try {
    const userId = req.user.id;

    // Query dengan filter opsional
    let query = "SELECT * FROM recipes WHERE user_id = ?";
    const params = [userId];

    // Filter berdasarkan kategori
    if (req.query.category) {
      query += " AND category = ?";
      params.push(req.query.category);
    }

    // Pencarian berdasarkan judul
    if (req.query.search) {
      query += " AND title LIKE ?";
      params.push(`%${req.query.search}%`);
    }

    query += " ORDER BY created_at DESC";

    const [recipes] = await db.query(query, params);

    // Parse JSON string untuk ingredients dan steps
    const formattedRecipes = recipes.map((recipe) => ({
      ...recipe,
      ingredients: JSON.parse(recipe.ingredients || "[]"),
      steps: JSON.parse(recipe.steps || "[]"),
    }));

    res.json({
      success: true,
      data: formattedRecipes,
      total: formattedRecipes.length,
    });
  } catch (error) {
    console.error("Get recipes error:", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan server",
    });
  }
};

// Mendapatkan detail satu resep
exports.getRecipeById = async (req, res) => {
  try {
    const userId = req.user.id;
    const recipeId = req.params.id;

    const [recipes] = await db.query(
      "SELECT * FROM recipes WHERE id = ? AND user_id = ?",
      [recipeId, userId]
    );

    if (recipes.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Resep tidak ditemukan",
      });
    }

    const recipe = recipes[0];

    // Parse JSON string
    recipe.ingredients = JSON.parse(recipe.ingredients || "[]");
    recipe.steps = JSON.parse(recipe.steps || "[]");

    res.json({
      success: true,
      data: recipe,
    });
  } catch (error) {
    console.error("Get recipe detail error:", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan server",
    });
  }
};

// Membuat resep baru
exports.createRecipe = async (req, res) => {
  try {
    const userId = req.user.id;
    const { title, description, ingredients, steps, category, cookTime } =
      req.body;

    // Validasi input
    if (!title) {
      return res.status(400).json({
        success: false,
        message: "Judul resep harus diisi",
      });
    }

    if (!ingredients) {
      return res.status(400).json({
        success: false,
        message: "Bahan-bahan harus diisi",
      });
    }

    if (!steps) {
      return res.status(400).json({
        success: false,
        message: "Langkah masak harus diisi",
      });
    }

    // Parse ingredients dan steps jika berupa string
    let ingredientsArray = ingredients;
    let stepsArray = steps;

    if (typeof ingredients === "string") {
      try {
        ingredientsArray = JSON.parse(ingredients);
      } catch (e) {
        ingredientsArray = ingredients.split(",").map((item) => item.trim());
      }
    }

    if (typeof steps === "string") {
      try {
        stepsArray = JSON.parse(steps);
      } catch (e) {
        stepsArray = steps
          .split("\n")
          .map((item) => item.trim())
          .filter((item) => item);
      }
    }

    // URL gambar (jika ada file yang diupload)
    let imageUrl = null;
    if (req.file) {
      imageUrl = `/uploads/${req.file.filename}`;
    }

    // Simpan ke database
    const [result] = await db.query(
      `INSERT INTO recipes 
       (user_id, title, description, ingredients, steps, category, cook_time, image_url) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        title,
        description || "",
        JSON.stringify(ingredientsArray),
        JSON.stringify(stepsArray),
        category || "Lainnya",
        cookTime || 0,
        imageUrl,
      ]
    );

    res.status(201).json({
      success: true,
      message: "Resep berhasil ditambahkan",
      recipeId: result.insertId,
    });
  } catch (error) {
    console.error("Create recipe error:", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan server",
    });
  }
};

// Mengupdate resep
exports.updateRecipe = async (req, res) => {
  try {
    const userId = req.user.id;
    const recipeId = req.params.id;

    // Cek kepemilikan resep
    const [recipes] = await db.query(
      "SELECT * FROM recipes WHERE id = ? AND user_id = ?",
      [recipeId, userId]
    );

    if (recipes.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Resep tidak ditemukan atau bukan milik Anda",
      });
    }

    const { title, description, ingredients, steps, category, cookTime } =
      req.body;

    // Build query dinamis (hanya field yang dikirim yang akan diupdate)
    let updateFields = [];
    let params = [];

    if (title) {
      updateFields.push("title = ?");
      params.push(title);
    }

    if (description !== undefined) {
      updateFields.push("description = ?");
      params.push(description);
    }

    if (ingredients) {
      // Parse ingredients jika perlu
      let ingredientsArray = ingredients;
      if (typeof ingredients === "string") {
        try {
          ingredientsArray = JSON.parse(ingredients);
        } catch (e) {
          ingredientsArray = ingredients.split(",").map((item) => item.trim());
        }
      }
      updateFields.push("ingredients = ?");
      params.push(JSON.stringify(ingredientsArray));
    }

    if (steps) {
      // Parse steps jika perlu
      let stepsArray = steps;
      if (typeof steps === "string") {
        try {
          stepsArray = JSON.parse(steps);
        } catch (e) {
          stepsArray = steps
            .split("\n")
            .map((item) => item.trim())
            .filter((item) => item);
        }
      }
      updateFields.push("steps = ?");
      params.push(JSON.stringify(stepsArray));
    }

    if (category) {
      updateFields.push("category = ?");
      params.push(category);
    }

    if (cookTime) {
      updateFields.push("cook_time = ?");
      params.push(cookTime);
    }

    if (req.file) {
      // Hapus gambar lama jika ada
      if (recipes[0].image_url) {
        const oldImagePath = path.join(__dirname, "../", recipes[0].image_url);
        if (fs.existsSync(oldImagePath)) {
          fs.unlinkSync(oldImagePath);
        }
      }

      updateFields.push("image_url = ?");
      params.push(`/uploads/${req.file.filename}`);
    }

    if (updateFields.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Tidak ada data yang diupdate",
      });
    }

    params.push(recipeId, userId);

    await db.query(
      `UPDATE recipes SET ${updateFields.join(
        ", "
      )} WHERE id = ? AND user_id = ?`,
      params
    );

    res.json({
      success: true,
      message: "Resep berhasil diupdate",
    });
  } catch (error) {
    console.error("Update recipe error:", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan server",
    });
  }
};

// Menghapus resep
exports.deleteRecipe = async (req, res) => {
  try {
    const userId = req.user.id;
    const recipeId = req.params.id;

    // Ambil data resep untuk mendapatkan nama file gambar
    const [recipes] = await db.query(
      "SELECT image_url FROM recipes WHERE id = ? AND user_id = ?",
      [recipeId, userId]
    );

    if (recipes.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Resep tidak ditemukan atau bukan milik Anda",
      });
    }

    // Hapus file gambar jika ada
    if (recipes[0].image_url) {
      const imagePath = path.join(__dirname, "../", recipes[0].image_url);
      if (fs.existsSync(imagePath)) {
        fs.unlinkSync(imagePath);
      }
    }

    // Hapus data dari database
    const [result] = await db.query(
      "DELETE FROM recipes WHERE id = ? AND user_id = ?",
      [recipeId, userId]
    );

    res.json({
      success: true,
      message: "Resep berhasil dihapus",
    });
  } catch (error) {
    console.error("Delete recipe error:", error);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan server",
    });
  }
};
