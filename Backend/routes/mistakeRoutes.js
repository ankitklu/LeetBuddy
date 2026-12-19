const express = require("express");
const router = express.Router();
const { recordMistake, getMistakeProfile } = require("../controllers/mistakeController");

router.post("/", recordMistake);
router.get("/:username/profile", getMistakeProfile);

module.exports = router;
