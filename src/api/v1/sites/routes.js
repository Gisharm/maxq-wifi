'use strict';

const Joi = require('@hapi/joi');
const handlers = require('./handlers');

const routes = [
    {
        method: 'GET',
        path: '/api/v1/sites',
        handler: handlers.listSites,
        options: { auth: 'jwt', tags: ['api', 'sites'] }
    },
    {
        method: 'POST',
        path: '/api/v1/sites',
        handler: handlers.createSite,
        options: {
            auth: 'jwt',
            validate: {
                payload: Joi.object({
                    name: Joi.string().trim().min(1).max(100).required(),
                    ssidName: Joi.string().trim().min(1).max(64),
                    code: Joi.string().trim().regex(/^[a-zA-Z0-9_-]{2,32}$/).required(),
                    omadaSiteId: Joi.string().trim().max(128),
                    address: Joi.string().trim().max(300),
                    location: Joi.object({
                        latitude: Joi.number().min(-90).max(90).required(),
                        longitude: Joi.number().min(-180).max(180).required()
                    }),
                    timezone: Joi.string().max(64)
                })
            },
            tags: ['api', 'sites']
        }
    },
    {
        method: 'GET',
        path: '/api/v1/sites/{siteId}/plans',
        handler: handlers.listPlans,
        options: {
            auth: 'jwt',
            validate: { params: Joi.object({ siteId: Joi.string().hex().length(24).required() }) },
            tags: ['api', 'plans']
        }
    },
    {
        method: 'POST',
        path: '/api/v1/sites/{siteId}/plans',
        handler: handlers.createPlan,
        options: {
            auth: 'jwt',
            validate: {
                params: Joi.object({ siteId: Joi.string().hex().length(24).required() }),
                payload: Joi.object({
                    name: Joi.string().trim().min(1).max(100).required(),
                    price: Joi.number().min(0).required(),
                    currency: Joi.string().uppercase().regex(/^[A-Z]{3}$/).required(),
                    durationMinutes: Joi.number().integer().min(1).required(),
                    downloadMbps: Joi.number().min(0),
                    uploadMbps: Joi.number().min(0),
                    isActive: Joi.boolean()
                })
            },
            tags: ['api', 'plans']
        }
    }
];

module.exports = routes;