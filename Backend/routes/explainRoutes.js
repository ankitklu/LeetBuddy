const express = require("express");
const router = express.Router();
const { explainFailure } = require("../controllers/explainController");

router.post("/", explainFailure);

module.exports = router;
