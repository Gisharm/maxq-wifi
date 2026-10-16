'use strict';

const Joi = require('@hapi/joi');
const handlers = require('./handlers');

const siteQuery = Joi.object({
    siteId: Joi.string().hex().length(24)
});

module.exports = [
    {
        method: 'GET',
        path: '/api/v1/management/dashboard',
        handler: handlers.getDashboard,
        options: {
            auth: 'jwt',
            validate: {
                query: Joi.object({
                    range: Joi.string().valid('7d', '30d', 'month', 'all').default('30d'),
                    siteId: Joi.string().hex().length(24)
                })
            },
            tags: ['api', 'management']
        }
    },
    {
        method: 'GET',
        path: '/api/v1/management/devices',
        handler: handlers.listDevices,
        options: { auth: 'jwt', validate: { query: siteQuery }, tags: ['api', 'management'] }
    },
    {
        method: 'POST',
        path: '/api/v1/management/devices/{sessionId}/disconnect',
        handler: handlers.disconnectDevice,
        options: {
            auth: 'jwt',
            validate: { params: Joi.object({ sessionId: Joi.string().hex().length(24).required() }) },
            tags: ['api', 'management']
        }
    }
];