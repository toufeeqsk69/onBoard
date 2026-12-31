const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
for (const key of ['MONGO_URI', 'JWT_SECRET']) {
    if (!process.env[key]) throw new Error(`Missing ${key}. Run npm run setup or check server/.env.`);
}
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');

// Import Routes
const candidateRoutes = require('./routes/candidateRoutes');
const jobConfigRoutes = require('./routes/jobConfigRoutes');
const authRoutes = require('./routes/authRoutes'); 
const userRoutes = require('./routes/userRoutes');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Register Routes
app.use('/api/portal', require('./routes/portalRoutes'));
app.use('/api/candidates', candidateRoutes);
app.use('/api/job-config', jobConfigRoutes);
app.use('/api/auth', authRoutes); 
app.use('/api/user', userRoutes);

app.use('/api', (req, res) => res.status(404).json({ error: 'API endpoint not found' }));
app.use((err, req, res, next) => {
    if (err.name === 'MulterError') {
        return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'PDF exceeds 10 MB.' : err.message });
    }
    if (err.name === 'ValidationError' || err.name === 'CastError') {
        return res.status(400).json({ error: 'Invalid information. Check the fields and try again.' });
    }
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('API request failed', err.name);
    res.status(500).json({ error: 'Could not complete this request.' });
});

const client = path.join(__dirname, '../client/dist');
app.use(express.static(client));
app.get(['/', '/login', '/create-job', '/candidate/:id', '/jobs/:jobId', '/resumes', '/applications'], (req, res) => {
    res.sendFile(path.join(client, 'index.html'));
});

if (require.main === module) {
    const port = Number(process.env.PORT || 5000);
    connectDB().then(() => {
        app.listen(port, () => console.log(`OnBoard running at http://localhost:${port}`));
    });
}

module.exports = app;
