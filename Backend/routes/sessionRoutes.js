const express = require("express")
const router = express.Router()
const { checkSession, createSession, useSession, updateSesssion } = require("../controllers/sessionController")

router.post("/check", checkSession)     // Step 1: Validate unique session name
router.post("/create", createSession)   // Step 2: Create session
router.post("/use", useSession)         // Step 3: Fetch sessions by email+password
router.post("/updateSession", updateSesssion); 

module.exports = router
