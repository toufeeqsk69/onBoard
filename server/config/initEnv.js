const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
    console.log('Keeping existing server/.env');
} else {
    const settings = [
        'PORT=5000',
        'MONGO_URI=mongodb://127.0.0.1:27017/onboard',
        'JWT_SECRET=' + randomBytes(32).toString('hex'),
        'GEMINI_API_KEY=',
        ''
    ];
    fs.writeFileSync(envFile, settings.join('\n'), { flag: 'wx', mode: 0o600 });
    console.log('Created server/.env for local development');
}
