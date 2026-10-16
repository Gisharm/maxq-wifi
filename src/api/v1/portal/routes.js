'use strict';

const Joi = require('@hapi/joi');
const handlers = require('./handlers');

module.exports = [
    {
        method: 'GET',
        path: '/api/v1/portal/sites',
        handler: handlers.listPortalSites,
        options: { auth: false, tags: ['api', 'portal'] }
    },
    {
        method: 'GET',
        path: '/api/v1/portal/sites/{siteId}',
        handler: handlers.getSitePortal,
        options: {
            auth: false,
            validate: { params: Joi.object({ siteId: Joi.string().hex().length(24).required() }) },
            tags: ['api', 'portal']
        }
    },
    {
        method: 'POST',
        path: '/api/v1/portal/sites/{siteId}/purchase',
        handler: handlers.startPurchase,
        options: {
            auth: false,
            validate: {
                params: Joi.object({ siteId: Joi.string().hex().length(24).required() }),
                payload: Joi.object({
                    planId: Joi.string().hex().length(24).required(),
                    phoneNumber: Joi.string().regex(/^(?:254|\+254|0)?(7[0-9]{8})$/).required(),
                    clientMac: Joi.string().regex(/^(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/).required(),
                    clientIp: Joi.string().ip({ version: ['ipv4', 'ipv6'] })
                })
            },
            tags: ['api', 'portal']
        }
    },
    {
        method: 'GET',
        path: '/api/v1/portal/purchases/{transactionId}',
        handler: handlers.getPurchaseStatus,
        options: {
            auth: false,
            validate: {
                params: Joi.object({ transactionId: Joi.string().hex().length(24).required() }),
                query: Joi.object({ token: Joi.string().hex().length(64).required() })
            },
            tags: ['api', 'portal']
        }
    }
];