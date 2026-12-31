const express = require('express');
const router = express.Router();
const { register, login, getMe } = require('../controllers/authController');
const auth = require('../middleware/auth');

function validateCredentials(req, res, next) {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || !username.trim() || typeof password !== 'string' || !password.trim()) {
        return res.status(400).json({ message: 'Username and password are required.' });
    }
    req.body.username = username.trim();
    next();
}

router.post('/register', validateCredentials, register);
router.post('/login', validateCredentials, login);
router.get('/me', auth, getMe); // Protected route

module.exports = router;
