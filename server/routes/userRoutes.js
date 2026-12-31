const express = require('express');
const router = express.Router();
const { resetJob, getTopCandidates } = require('../controllers/userController');

const auth = require('../middleware/auth'); 

router.use(auth, auth.requireRole('recruiter'));

// Reset Job
router.delete('/reset-job', resetJob);

// Leaderboard
router.get('/top-candidates', getTopCandidates);

module.exports = router;
