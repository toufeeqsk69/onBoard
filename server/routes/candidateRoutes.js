const express = require('express');
const router = express.Router();
const multer = require('multer');
const auth = require('../middleware/auth'); 
const { 
    uploadResume, 
    predictCandidate, 
    getAllCandidates, 
    getCandidateById,
    deleteCandidate,
    updatePipelineStatus
} = require('../controllers/candidateController');

// Configure Multer to store file in memory for immediate parsing
const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

router.use(auth, auth.requireRole('recruiter'));
router.param('id', (req, res, next, id) => {
    if (!require('mongoose').isObjectIdOrHexString(id)) return res.status(404).json({ error: 'Candidate not found' });
    next();
});
router.post('/upload', upload.single('resume'), uploadResume);
router.post('/:id/predict', predictCandidate);

// Pipeline status updates
router.patch('/:id/status', updatePipelineStatus);

router.get('/', getAllCandidates);
router.get('/:id', getCandidateById);
router.delete('/:id', deleteCandidate);

module.exports = router;
