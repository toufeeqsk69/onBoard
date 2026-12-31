const jwt = require('jsonwebtoken');

const User = require('../models/User');

module.exports = async function(req, res, next) {
    const token = req.header('Authorization')?.replace('Bearer ', '');

    if (!token) {
        return res.status(401).json({ error: 'No token, authorization denied' });
    }

    let id;
    try {
        id = jwt.verify(token, process.env.JWT_SECRET).user.id;
    } catch {
        return res.status(401).json({ error: 'Token is not valid' });
    }
    const user = await User.findById(id).select('role username');
    if (!user) return res.status(401).json({ error: 'Account no longer exists' });
    req.user = { id: user.id, role: user.role, username: user.username };
    next();
};

module.exports.requireRole = role => (req, res, next) => {
    if (req.user.role !== role) return res.status(403).json({ error: 'This action is unavailable for your account type.' });
    next();
};
