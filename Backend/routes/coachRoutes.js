const express = require("express");
const router = express.Router();
const { streamCoach } = require("../controllers/coachController");

router.post("/stream", streamCoach);

module.exports = router;
