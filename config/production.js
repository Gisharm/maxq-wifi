const defaultConfig = require('./default');

const requiredEnvironmentVariables = ['MONGO_URI', 'JWT_SECRET', 'JWT_REFRESH_SECRET'];
const missingVariables = requiredEnvironmentVariables.filter((name) => !process.env[name]);

if (missingVariables.length > 0) {
    throw new Error(`Missing required production environment variables: ${missingVariables.join(', ')}`);
}

if (process.env.JWT_SECRET.length < 32 || process.env.JWT_REFRESH_SECRET.length < 32) {
    throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must each be at least 32 characters long');
}

if (process.env.JWT_SECRET === process.env.JWT_REFRESH_SECRET) {
    throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must be different');
}

module.exports = {
    ...defaultConfig,
    database: {
        uri: process.env.MONGO_URI
    }
};