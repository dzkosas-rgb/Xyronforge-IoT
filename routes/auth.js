const express = require("express");
const router = express.Router();

const authController = require("../controllers/authController");

// ===============================
// Landing Page
// ===============================
router.get("/", (req, res) => {
    res.render("index");
});

// ===============================
// Register
// ===============================
router.get("/register", authController.showRegister);
router.post("/register", authController.register);

// ===============================
// Login
// ===============================
router.get("/login", authController.showLogin);
router.post("/login", authController.login);

// ===============================
// Logout
// ===============================
router.get("/logout", authController.logout);

module.exports = router;