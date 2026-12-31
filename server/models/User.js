const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
    role: { type: String, enum: ['recruiter', 'seeker'], default: 'recruiter', immutable: true },
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true }, // Store hashed password here
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('User', UserSchema);
