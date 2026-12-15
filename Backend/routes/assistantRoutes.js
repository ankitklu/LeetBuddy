const express = require("express");
const router = express.Router();
const { streamAssistant } = require("../controllers/assistantController");

router.post("/stream", streamAssistant);

module.exports = router;
