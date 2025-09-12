const express = require("express");
const { createOrGetUser } = require("../controllers/userController");

const router = express.Router();

// POST /api/users/create-or-get
router.post("/create-or-get", createOrGetUser);

module.exports = router;
