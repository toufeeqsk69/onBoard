const User = require('../models/User');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const { isGeminiEnabled } = require('../services/geminiService');

function publicUser(user) {
    return {
        id: user.id,
        username: user.username,
        role: user.role,
        geminiEnabled: isGeminiEnabled()
    };
}

// Generate JWT Helper
const generateToken = (user) => {
    return jwt.sign(
        { user: { id: user.id } }, 
        process.env.JWT_SECRET, 
        { expiresIn: '7d' } // Token lasts 7 days
    );
};

// 1. Register User
exports.register = async (req, res) => {
    try {
        const { username, password, role = 'recruiter' } = req.body;
        if (!['recruiter', 'seeker'].includes(role)) {
            return res.status(400).json({ message: 'Choose a valid account type.' });
        }

        // Check if user exists
        let user = await User.exists({ username });
        if (user) {
            return res.status(400).json({ message: 'User already exists' });
        }

        // Hash Password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // Create User
        user = new User({
            username, role,
            password: hashedPassword
        });

        await user.save();

        // Return Token
        const token = generateToken(user);
        
        // Return user data (excluding password)
        res.status(201).json({ token, user: publicUser(user) });

    } catch (error) {
        if (error.code === 11000) return res.status(409).json({ message: 'User already exists' });
        console.error("Register Error:", error);
        res.status(500).json({ message: 'Server error' });
    }
};

// 2. Login User
exports.login = async (req, res) => {
    try {
        const { username, password } = req.body;

        // Check User
        const user = await User.findOne({ username }).select('username password role');
        if (!user) {
            return res.status(400).json({ message: 'Invalid credentials' });
        }

        // Check Password
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(400).json({ message: 'Invalid credentials' });
        }

        // Return Token
        const token = generateToken(user);
        
        res.json({ token, user: publicUser(user) });

    } catch (error) {
        console.error("Login Error:", error);
        res.status(500).json({ message: 'Server error' });
    }
};

// 3. Get Current User (Load User on Refresh)
exports.getMe = async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select('username role');
        if (!user) return res.status(401).json({ message: 'Account no longer exists' });
        res.json(publicUser(user));
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};
