'use strict';

const Boom = require('@hapi/boom');
const Site = require('../../../models/site');
const WifiPlan = require('../../../models/wifi-plan');
const { logger } = require('../../../core/utils/logger');

exports.listSites = async (request) => {
    return Site.find({ ownerId: request.auth.credentials.id }).sort({ name: 1 });
};

exports.createSite = async (request, h) => {
    try {
        const site = await Site.create({
            ...request.payload,
            ownerId: request.auth.credentials.id
        });
        return h.response({ success: true, data: site }).code(201);
    } catch (error) {
        if (error.code === 11000) {
            return Boom.conflict('A site with this code already exists in your account');
        }
        logger.error('Error creating site', { error: error.message });
        return Boom.badImplementation('Error creating site');
    }
};

exports.listPlans = async (request) => {
    return WifiPlan.find({
        ownerId: request.auth.credentials.id,
        siteId: request.params.siteId
    }).sort({ price: 1 });
};

exports.createPlan = async (request, h) => {
    try {
        const ownerId = request.auth.credentials.id;
        const site = await Site.findOne({ _id: request.params.siteId, ownerId });
        if (!site) {
            return Boom.notFound('Site not found');
        }

        const plan = await WifiPlan.create({
            ...request.payload,
            ownerId,
            siteId: site._id
        });
        return h.response({ success: true, data: plan }).code(201);
    } catch (error) {
        logger.error('Error creating Wi-Fi plan', { error: error.message });
        return Boom.badImplementation('Error creating Wi-Fi plan');
    }
};