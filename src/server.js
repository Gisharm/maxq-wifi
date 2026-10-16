// src/server.js
'use strict';

const Hapi = require('@hapi/hapi');
const Jwt = require('@hapi/jwt');
const Joi = require("joi");
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const Path = require('path');
const { logger } = require('../src/core/utils/logger');
const { ensureBootstrapAdmin } = require('./api/v1/auth/handlers');

// Load environment variables
dotenv.config();

const init = async () => {
    const corsOrigins = process.env.CORS_ORIGINS
        ? process.env.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean)
        : process.env.NODE_ENV === 'production' ? [] : ['*'];
    const server = Hapi.server({
        port: Number(process.env.PORT) || 3000,
        host: process.env.HOST || '0.0.0.0',
        routes: {
            cors: corsOrigins.length === 0 ? false : {
                origin: corsOrigins,
                headers: ['Accept', 'Authorization', 'Content-Type', 'If-None-Match'],
                credentials: true
            }
        }
    });

    const config = require('../config');
    await mongoose.connect(config.database.uri);
    await ensureBootstrapAdmin();

    // Register plugins
    await registerPlugins(server);

    // ✅ Register JWT before routes
    await server.register(Jwt);
    server.validator(Joi);

    server.auth.strategy('jwt', 'jwt', {
        keys: process.env.JWT_SECRET,
        verify: {
            aud: false,
            iss: false,
            sub: false,
            nbf: true,
            exp: true,
        },
        validate: (artifacts, request, h) => {
            const payload = artifacts.decoded && artifacts.decoded.payload;
            if (!payload || !payload.id) {
                return { isValid: false };
            }
            return {
                isValid: true,
                credentials: {
                    id: payload.id,
                    userId: payload.id,
                    role: payload.role,
                    mustChangePassword: payload.mustChangePassword === true
                },
            };
        },
    });

    server.auth.default('jwt');

    server.ext('onPreHandler', (request, h) => {
        const credentials = request.auth.credentials;
        const readingOwnProfile = request.method === 'get' && request.route.path === '/api/v1/auth/me';
        const changingPassword = request.method === 'put' &&
            request.route.path === '/api/v1/auth/me' &&
            request.payload && request.payload.newPassword;

        if (request.auth.isAuthenticated && credentials.mustChangePassword && !readingOwnProfile && !changingPassword) {
            return h.response({
                success: false,
                message: 'Change the temporary password before using the API.'
            }).code(403);
        }

        return h.continue;
    });

    // ✅ Now register routes after authentication is set up
    await registerRoutes(server);

    // Error handling
    server.ext('onPreResponse', (request, h) => {
        const response = request.response;
        if (!response.isBoom) {
            return h.continue;
        }

        logger.error(`Error: ${response.message}`, { stack: response.stack });

        // Custom error transformation
        const error = response.output.payload;
        error.success = false;

        return h.response(error).code(error.statusCode);
    });

    await server.start();
    logger.info(`Server running on ${server.info.uri}`);

    return server;
};


const registerPlugins = async (server) => {
    // Register plugins here
    await server.register([
        require('@hapi/inert'),
        require('@hapi/vision')
    ]);
};

const registerRoutes = async (server) => {
    // Register API routes
    server.route({
        method: 'GET',
        path: '/portal',
        options: { auth: false },
        handler: (request, h) => h.file(Path.join(__dirname, 'public', 'portal.html'))
    });

    server.route({
        method: 'GET',
        path: '/admin',
        options: { auth: false },
        handler: (request, h) => h.file(Path.join(__dirname, 'public', 'admin.html'))
    });

    server.route({
        method: 'GET',
        path: '/',
        options: {
            auth: false,
        },
        handler: (request, h) => {
            return { 
                status: 'success',
                message: 'MPESA Connect API is running' 
            };
        }
    });

    server.route({
        method: 'GET',
        path: '/health',
        options: { auth: false },
        handler: (request, h) => {
            const isDatabaseReady = mongoose.connection.readyState === 1;
            return h.response({ status: isDatabaseReady ? 'ok' : 'unavailable' })
                .code(isDatabaseReady ? 200 : 503);
        }
    });

    // Import and register other route groups
    const authRoutes = require('../src/api/v1/auth/routes');
    const c2bRoutes = require('../src/api/v1/c2b/routes');
    const b2cRoutes = require('../src/api/v1/b2c/routes');
    const stkRoutes = require('../src/api/v1/stk/routes');
    const siteRoutes = require('../src/api/v1/sites/routes');
    const portalRoutes = require('../src/api/v1/portal/routes');
    const managementRoutes = require('../src/api/v1/management/routes');
    
    server.route([
        ...authRoutes,
        ...c2bRoutes,
        ...b2cRoutes,
        ...stkRoutes,
        ...siteRoutes,
        ...portalRoutes,
        ...managementRoutes
    ]);
};

process.on('unhandledRejection', (err) => {
    logger.error(`Unhandled Rejection: ${err.message}`, { stack: err.stack });
    process.exit(1);
});

// For testing purposes, don't automatically start the server
if (!module.parent) {
    init().then((server) => {
        const shutdown = async () => {
            await server.stop({ timeout: 10000 });
            await mongoose.disconnect();
        };

        process.once('SIGINT', shutdown);
        process.once('SIGTERM', shutdown);
    }).catch((err) => {
        logger.error('Server startup failed', { error: err.message, stack: err.stack });
        process.exit(1);
    });
}

module.exports = { init };