// src/api/v1/auth/routes.js
'use strict';

const Joi = require('@hapi/joi');
const handlers = require('./handlers');

const routes = [
    {
        method: 'POST',
        path: '/api/v1/auth/register',
        handler: handlers.register,
        options: {
            auth: false,
            validate: {
                payload: Joi.object({
                    name: Joi.string().required(),
                    email: Joi.string().email().required(),
                    password: Joi.string().min(8).required(),
                    confirmPassword: Joi.string().valid(Joi.ref('password')).required()
                })
            },
            description: 'Register a new user',
            tags: ['api', 'auth']
        }
    },
    {
        method: 'POST',
        path: '/api/v1/auth/login',
        handler: handlers.login,
        options: {
            auth: false,
            validate: {
                payload: Joi.object({
                    email: Joi.string().email().required(),
                    password: Joi.string().required()
                })
            },
            description: 'Login a user',
            tags: ['api', 'auth']
        }
    },
    {
        method: 'POST',
        path: '/api/v1/auth/refresh',
        handler: handlers.refreshToken,
        options: {
            auth: false,
            validate: {
                payload: Joi.object({
                    refreshToken: Joi.string().required()
                })
            },
            description: 'Refresh access token',
            tags: ['api', 'auth']
        }
    },
    {
        method: 'POST',
        path: '/api/v1/auth/forgot-password',
        handler: handlers.forgotPassword,
        options: {
            auth: false,
            validate: {
                payload: Joi.object({
                    email: Joi.string().email().required()
                })
            },
            description: 'Request password reset',
            tags: ['api', 'auth']
        }
    },
    {
        method: 'POST',
        path: '/api/v1/auth/reset-password',
        handler: handlers.resetPassword,
        options: {
            auth: false,
            validate: {
                payload: Joi.object({
                    token: Joi.string().required(),
                    password: Joi.string().min(8).required(),
                    confirmPassword: Joi.string().valid(Joi.ref('password')).required()
                })
            },
            description: 'Reset password',
            tags: ['api', 'auth']
        }
    },
    {
        method: 'GET',
        path: '/api/v1/admin/users',
        handler: handlers.listAdminUsers,
        options: {
            auth: 'jwt',
            description: 'List all users for admins',
            tags: ['api', 'admin']
        }
    },
    {
        method: 'POST',
        path: '/api/v1/admin/users',
        handler: handlers.createAdminUser,
        options: {
            auth: 'jwt',
            validate: {
                payload: Joi.object({
                    name: Joi.string().trim().min(1).max(100).required(),
                    email: Joi.string().email().required(),
                    password: Joi.string().min(8).required(),
                    role: Joi.string().valid('user', 'admin').default('user')
                })
            },
            description: 'Create a new user account',
            tags: ['api', 'admin']
        }
    },
    {
        method: 'PATCH',
        path: '/api/v1/admin/users/{userId}/status',
        handler: handlers.toggleAdminUserStatus,
        options: {
            auth: 'jwt',
            validate: {
                params: Joi.object({ userId: Joi.string().hex().length(24).required() }),
                payload: Joi.object({ isActive: Joi.boolean().required() })
            },
            description: 'Enable or disable a user account',
            tags: ['api', 'admin']
        }
    },
    {
        method: 'GET',
        path: '/api/v1/auth/me',
        handler: handlers.getProfile,
        options: {
            auth: 'jwt',
            description: 'Get current user profile',
            tags: ['api', 'auth']
        }
    },
    {
        method: 'PUT',
        path: '/api/v1/auth/me/mpesa-config',
        handler: handlers.updateMpesaConfig,
        options: {
            auth: 'jwt',
            validate: {
                payload: Joi.object({
                    environment: Joi.string().valid('sandbox', 'production').required(),
                    consumerKey: Joi.string().min(1).max(512).required(),
                    consumerSecret: Joi.string().min(1).max(512).required(),
                    shortCode: Joi.string().regex(/^[0-9]{3,8}$/).required(),
                    passKey: Joi.string().min(1).max(512).required(),
                    callbackBaseUrl: Joi.string().uri({ scheme: ['https', 'http'] })
                })
            },
            tags: ['api', 'auth']
        }
    },
    {
        method: 'PUT',
        path: '/api/v1/auth/me',
        handler: handlers.updateProfile,
        options: {
            auth: 'jwt',
            validate: {
                payload: Joi.object({
                    name: Joi.string(),
                    email: Joi.string().email(),
                    currentPassword: Joi.string().when('newPassword', {
                        is: Joi.exist(),
                        then: Joi.required()
                    }),
                    newPassword: Joi.string().min(8),
                    confirmPassword: Joi.string().valid(Joi.ref('newPassword')).when('newPassword', {
                        is: Joi.exist(),
                        then: Joi.required()
                    })
                })
            },
            description: 'Update user profile',
            tags: ['api', 'auth']
        }
    }
];

module.exports = routes;