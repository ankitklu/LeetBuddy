const express = require("express");
const router = express.Router();
const { findSimilar } = require("../controllers/similarController");

router.post("/", findSimilar);

module.exports = router;
