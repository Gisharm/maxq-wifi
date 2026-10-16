'use strict';

const mongoose = require('mongoose');

const wifiSessionSchema = new mongoose.Schema({
    ownerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    siteId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Site',
        required: true
    },
    planId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'WifiPlan',
        required: true
    },
    transactionId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Transaction',
        required: true,
        unique: true
    },
    phoneNumber: {
        type: String,
        required: true
    },
    clientMac: {
        type: String,
        required: true
    },
    clientIp: String,
    planName: String,
    price: {
        type: Number,
        required: true
    },
    currency: {
        type: String,
        required: true
    },
    durationMinutes: {
        type: Number,
        required: true
    },
    status: {
        type: String,
        enum: ['PAID_PENDING_AUTHORIZATION', 'AUTHORIZING', 'ACTIVE', 'DISCONNECTED', 'EXPIRED', 'FAILED'],
        default: 'PAID_PENDING_AUTHORIZATION'
    },
    accessRecordId: String,
    paidAt: Date,
    expiresAt: Date,
    authorizedAt: Date,
    disconnectedAt: Date
}, { timestamps: true });

wifiSessionSchema.index({ ownerId: 1, siteId: 1, createdAt: -1 });
wifiSessionSchema.index({ siteId: 1, clientMac: 1, status: 1 });

module.exports = mongoose.model('WifiSession', wifiSessionSchema);