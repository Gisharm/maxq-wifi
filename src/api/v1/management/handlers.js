'use strict';

const Boom = require('@hapi/boom');
const mongoose = require('mongoose');
const Site = require('../../../models/site');
const WifiSession = require('../../../models/wifi-session');
const OmadaController = require('../../../core/network/omada-controller');
const config = require('../../../../config');
const { logger } = require('../../../core/utils/logger');

const normalizeMac = (mac) => mac.replace(/[:-]/g, '').match(/.{2}/g).join('-').toUpperCase();

const getDateRange = (range, now) => {
    if (range === 'all') return null;

    const start = new Date(now);
    if (range === 'month') {
        start.setDate(1);
        start.setHours(0, 0, 0, 0);
    } else {
        start.setDate(start.getDate() - (range === '7d' ? 6 : 29));
        start.setHours(0, 0, 0, 0);
    }
    return start;
};

exports.getDashboard = async (request) => {
    const ownerId = new mongoose.Types.ObjectId(request.auth.credentials.id);
    const now = new Date();
    const range = request.query.range || '30d';
    const startAt = getDateRange(range, now);
    const match = { ownerId, paidAt: { $lte: now } };

    if (startAt) match.paidAt.$gte = startAt;
    if (request.query.siteId) match.siteId = new mongoose.Types.ObjectId(request.query.siteId);

    const [earnings, siteEarnings, activeSessions, pendingAuthorization, recentSales] = await Promise.all([
        WifiSession.aggregate([
            { $match: match },
            { $group: { _id: '$currency', gross: { $sum: '$price' }, sales: { $sum: 1 } } },
            { $sort: { _id: 1 } }
        ]),
        WifiSession.aggregate([
            { $match: match },
            { $group: { _id: { siteId: '$siteId', currency: '$currency' }, gross: { $sum: '$price' }, sales: { $sum: 1 } } },
            { $sort: { gross: -1 } }
        ]),
        WifiSession.countDocuments({
            ownerId,
            status: 'ACTIVE',
            expiresAt: { $gt: now },
            ...(request.query.siteId ? { siteId: request.query.siteId } : {})
        }),
        WifiSession.countDocuments({
            ownerId,
            status: { $in: ['PAID_PENDING_AUTHORIZATION', 'AUTHORIZING'] },
            ...(request.query.siteId ? { siteId: request.query.siteId } : {})
        }),
        WifiSession.find(match)
            .sort({ paidAt: -1 })
            .limit(8)
            .select('siteId planName price currency paidAt status')
            .lean()
    ]);

    const siteIds = [...new Set([
        ...siteEarnings.map(item => item._id.siteId.toString()),
        ...recentSales.map(item => item.siteId.toString())
    ])];
    const sites = await Site.find({ ownerId, _id: { $in: siteIds } }).select('name code').lean();
    const siteNames = new Map(sites.map(site => [site._id.toString(), site.name]));

    return {
        success: true,
        data: {
            range,
            from: startAt,
            to: now,
            grossByCurrency: earnings,
            sales: earnings.reduce((total, item) => total + item.sales, 0),
            activeSessions,
            pendingAuthorization,
            bySite: siteEarnings.map(item => ({
                siteId: item._id.siteId,
                siteName: siteNames.get(item._id.siteId.toString()) || 'Unknown site',
                currency: item._id.currency,
                gross: item.gross,
                sales: item.sales
            })),
            recentSales: recentSales.map(item => ({
                siteName: siteNames.get(item.siteId.toString()) || 'Unknown site',
                planName: item.planName,
                price: item.price,
                currency: item.currency,
                paidAt: item.paidAt,
                status: item.status
            }))
        }
    };
};

exports.listDevices = async (request) => {
    const ownerId = request.auth.credentials.id;
    const now = new Date();
    const sessionFilter = {
        ownerId,
        status: 'ACTIVE',
        expiresAt: { $gt: now },
        ...(request.query.siteId ? { siteId: request.query.siteId } : {})
    };
    const sessions = await WifiSession.find(sessionFilter)
        .select('siteId clientMac clientIp phoneNumber planName expiresAt accessRecordId')
        .sort({ expiresAt: 1 })
        .lean();
    const siteIds = [...new Set(sessions.map(session => session.siteId.toString()))];
    const sites = await Site.find({ ownerId, _id: { $in: siteIds } })
        .select('name code omadaSiteId')
        .lean();
    const siteById = new Map(sites.map(site => [site._id.toString(), site]));
    const controller = new OmadaController(config.omada);
    const recordsBySite = new Map();
    const warnings = [];
    const controllerSites = new Map();

    for (const site of sites) {
        if (!site.omadaSiteId) {
            warnings.push(`${site.name}: Omada site ID is not configured.`);
        } else {
            controllerSites.set(site.omadaSiteId, site);
        }
    }

    await Promise.all([...controllerSites.entries()].map(async ([omadaSiteId, site]) => {
        try {
            const records = await controller.listAuthorizedClients(omadaSiteId);
            recordsBySite.set(site._id.toString(), records);
        } catch (error) {
            logger.warn('Could not load Omada authorizations for management page', {
                error: error.message,
                siteId: site._id.toString()
            });
            warnings.push(`${site.name}: Omada authorizations could not be loaded.`);
        }
    }));

    const devices = sessions.map(session => {
        const site = siteById.get(session.siteId.toString());
        const records = recordsBySite.get(session.siteId.toString());
        const normalizedMac = session.clientMac.replace(/[:-]/g, '').toUpperCase();
        const record = records && records.find(item =>
            String(item.clientMac || item.mac || '').replace(/[:-]/g, '').toUpperCase() === normalizedMac
        );

        return {
            sessionId: session._id,
            siteId: session.siteId,
            siteName: site ? site.name : 'Unknown site',
            siteCode: site ? site.code : '',
            clientMac: session.clientMac,
            clientIp: session.clientIp || '',
            phoneNumber: session.phoneNumber,
            planName: session.planName || 'Wi-Fi plan',
            expiresAt: session.expiresAt,
            controllerListed: records ? Boolean(record) : null,
            accessRecordId: session.accessRecordId || (record && (record.id || record.authClientId)) || null
        };
    });

    return { success: true, data: { devices, warnings } };
};

exports.disconnectDevice = async (request, h) => {
    const ownerId = request.auth.credentials.id;
    const session = await WifiSession.findOne({ _id: request.params.sessionId, ownerId });
    if (!session) return Boom.notFound('Wi-Fi session not found');
    if (session.status !== 'ACTIVE') return Boom.conflict('This Wi-Fi session is not active');
    if (session.expiresAt && session.expiresAt <= new Date()) {
        return Boom.conflict('This Wi-Fi session has already expired');
    }

    const site = await Site.findOne({ _id: session.siteId, ownerId }).select('omadaSiteId');
    if (!site || !site.omadaSiteId) return Boom.badRequest('Omada is not configured for this site');

    try {
        const controller = new OmadaController(config.omada);
        if (session.accessRecordId) {
            await controller.disconnect(site.omadaSiteId, session.accessRecordId);
        }
        await controller.unauthorizeClient(site.omadaSiteId, normalizeMac(session.clientMac));
    } catch (error) {
        logger.error('Could not disconnect Wi-Fi device', {
            error: error.message,
            sessionId: session._id.toString(),
            siteId: session.siteId.toString()
        });
        return Boom.badGateway('Omada could not disconnect this device. The session remains active.');
    }

    session.status = 'DISCONNECTED';
    session.disconnectedAt = new Date();
    await session.save();

    return h.response({
        success: true,
        data: { sessionId: session._id, status: session.status, disconnectedAt: session.disconnectedAt }
    });
};