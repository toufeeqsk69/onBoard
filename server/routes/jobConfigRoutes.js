const express = require('express');
const router = express.Router();
const multer = require('multer');
const auth = require('../middleware/auth'); 
const {
    createJobConfig, 
    getActiveConfig, 
    updateJobConfig,
    rollbackJobConfig,
    parseBenchmarks
} = require('../controllers/jobConfigController');

const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

router.use(auth, auth.requireRole('recruiter'));
router.post('/', upload.array('benchmark_resumes', 12), createJobConfig);
router.post('/parse-benchmarks', upload.array('benchmark_resumes', 12), parseBenchmarks);
router.get('/active', getActiveConfig);

// Feature 3: Route to update weights/filters of the active config
router.put('/active', updateJobConfig);
router.post('/rollback', rollbackJobConfig);

module.exports = router;
