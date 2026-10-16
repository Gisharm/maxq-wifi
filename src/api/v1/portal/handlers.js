'use strict';

const crypto = require('crypto');
const Boom = require('@hapi/boom');
const Site = require('../../../models/site');
const WifiPlan = require('../../../models/wifi-plan');
const WifiSession = require('../../../models/wifi-session');
const User = require('../../../models/user');
const Transaction = require('../../../models/transactions');
const StkPush = require('../../../core/mpesa/stk');
const { logger } = require('../../../core/utils/logger');

const normalizePhone = (phoneNumber) => phoneNumber.replace(/^0/, '254').replace(/^\+/, '');

exports.listPortalSites = async () => {
    const sites = await Site.find({ isActive: true }).select('name code ssidName').sort({ name: 1 });
    if (!sites.length) {
        return { success: true, data: [] };
    }

    const siteIdsWithPlans = await WifiPlan.distinct('siteId', {
        siteId: { $in: sites.map(site => site._id) },
        isActive: true
    });
    const availableSiteIds = new Set(siteIdsWithPlans.map(siteId => siteId.toString()));
    return {
        success: true,
        data: sites.filter(site => availableSiteIds.has(site._id.toString()))
    };
};

exports.getSitePortal = async (request) => {
    const site = await Site.findOne({ _id: request.params.siteId, isActive: true })
        .select('name code ssidName address');
    if (!site) {
        return Boom.notFound('Wi-Fi site not found');
    }

    const plans = await WifiPlan.find({ siteId: site._id, isActive: true })
        .select('name price currency durationMinutes downloadMbps uploadMbps')
        .sort({ price: 1 });

    return { success: true, data: { site, plans } };
};

exports.startPurchase = async (request, h) => {
    const { siteId } = request.params;
    const { planId, phoneNumber, clientMac, clientIp } = request.payload;
    const site = await Site.findOne({ _id: siteId, isActive: true });
    if (!site) {
        return Boom.notFound('Wi-Fi site not found');
    }

    const plan = await WifiPlan.findOne({ _id: planId, siteId, ownerId: site.ownerId, isActive: true });
    if (!plan) {
        return Boom.notFound('Wi-Fi plan not found');
    }
    if (plan.currency !== 'KES' || !Number.isInteger(plan.price) || plan.price < 1) {
        return Boom.badRequest('M-Pesa checkout currently requires a whole-number KES plan price');
    }

    const user = await User.findById(site.ownerId)
        .select('+mpesaConfig.consumerKey +mpesaConfig.consumerSecret +mpesaConfig.passKey');
    if (!user || !user.mpesaConfig || !user.mpesaConfig.consumerKey ||
        !user.mpesaConfig.consumerSecret || !user.mpesaConfig.shortCode || !user.mpesaConfig.passKey) {
        return Boom.badRequest('M-Pesa is not fully configured for this Wi-Fi operator');
    }

    const callbackUrl = user.mpesaConfig.callbackBaseUrl || process.env.DEFAULT_CALLBACK_URL;
    const baseUrl = user.mpesaConfig.environment === 'production'
        ? process.env.MPESA_PROD_URL
        : process.env.MPESA_SANDBOX_URL;
    if (!callbackUrl || !baseUrl) {
        return Boom.badRequest('M-Pesa callback URL or API environment URL is not configured');
    }

    const statusToken = crypto.randomBytes(32).toString('hex');
    const transaction = new Transaction({
        userId: user._id,
        type: 'STK',
        amount: plan.price,
        phoneNumber: normalizePhone(phoneNumber),
        description: `Wi-Fi: ${plan.name}`,
        accountReference: 'WIFI',
        metadata: {
            portalStatusTokenHash: crypto.createHash('sha256').update(statusToken).digest('hex'),
            wifiPurchase: {
                siteId: site._id,
                omadaSiteId: site.omadaSiteId,
                planId: plan._id,
                planName: plan.name,
                price: plan.price,
                currency: plan.currency,
                durationMinutes: plan.durationMinutes,
                clientMac: clientMac.toUpperCase(),
                clientIp
            }
        }
    });

    try {
        await transaction.save();
        const stkService = new StkPush({
            baseUrl,
            consumerKey: user.mpesaConfig.consumerKey,
            consumerSecret: user.mpesaConfig.consumerSecret,
            shortCode: user.mpesaConfig.shortCode,
            passKey: user.mpesaConfig.passKey,
            callbackUrl
        });
        const response = await stkService.initiate({
            phoneNumber: transaction.phoneNumber,
            amount: transaction.amount,
            accountReference: transaction._id.toString().slice(-12).toUpperCase(),
            transactionDesc: `Wi-Fi ${plan.name}`.slice(0, 100)
        });

        if (String(response.ResponseCode) !== '0' || !response.CheckoutRequestID) {
            transaction.status = 'FAILED';
            const resultCode = Number(response.ResponseCode);
            transaction.resultCode = Number.isFinite(resultCode) ? resultCode : undefined;
            transaction.resultDesc = response.ResponseDescription || 'M-Pesa rejected the payment request';
            transaction.rawResponse = response;
            await transaction.save();
            return Boom.badGateway('M-Pesa did not accept the payment request');
        }

        transaction.checkoutRequestId = response.CheckoutRequestID;
        transaction.merchantRequestId = response.MerchantRequestID;
        transaction.rawResponse = response;
        await transaction.save();

        return h.response({
            success: true,
            message: response.CustomerMessage || 'Complete the M-Pesa prompt on your phone',
            data: {
                transactionId: transaction._id,
                checkoutRequestId: transaction.checkoutRequestId,
                statusToken,
                status: transaction.status
            }
        }).code(202);
    } catch (error) {
        transaction.status = 'FAILED';
        transaction.resultDesc = error.response?.data?.errorMessage || error.message;
        await transaction.save();
        logger.error('Wi-Fi M-Pesa checkout failed', { error: error.message, transactionId: transaction._id });
        return Boom.badGateway('Could not start M-Pesa payment');
    }
};

exports.getPurchaseStatus = async (request) => {
    const { transactionId } = request.params;
    const { token } = request.query;
    const transaction = await Transaction.findOne({ _id: transactionId, type: 'STK' });
    if (!transaction || !transaction.metadata?.portalStatusTokenHash) {
        return Boom.notFound('Purchase not found');
    }

    const expected = Buffer.from(transaction.metadata.portalStatusTokenHash, 'hex');
    const supplied = Buffer.from(crypto.createHash('sha256').update(token).digest('hex'), 'hex');
    if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
        return Boom.unauthorized('Invalid purchase status token');
    }

    const session = await WifiSession.findOne({ transactionId: transaction._id })
        .select('status expiresAt durationMinutes planName');
    return {
        success: true,
        data: {
            paymentStatus: transaction.status,
            resultDescription: transaction.resultDesc,
            access: session
        }
    };
};