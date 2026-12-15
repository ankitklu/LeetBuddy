const express = require("express");
const router = express.Router();
const { getHints, requestHint } = require("../controllers/hintController");

router.get("/:username/:slug", getHints);
router.post("/", requestHint);

module.exports = router;
