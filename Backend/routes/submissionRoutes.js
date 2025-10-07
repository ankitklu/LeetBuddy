const express = require("express");
const router = express.Router();
const {
  createSubmission,
  getUserSubmissions,
  getSubmissionStats,
  getAvailableMonths
} = require("../controllers/submissionController");

router.post("/", createSubmission);
router.get("/user/:username", getUserSubmissions);
router.get("/user/:username/stats", getSubmissionStats);
router.get("/user/:username/months", getAvailableMonths);

module.exports = router;