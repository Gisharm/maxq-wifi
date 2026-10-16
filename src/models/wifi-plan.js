'use strict';

const mongoose = require('mongoose');

const wifiPlanSchema = new mongoose.Schema({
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
    name: {
        type: String,
        required: true,
        trim: true
    },
    price: {
        type: Number,
        required: true,
        min: 0
    },
    currency: {
        type: String,
        required: true,
        uppercase: true,
        match: /^[A-Z]{3}$/
    },
    durationMinutes: {
        type: Number,
        required: true,
        min: 1
    },
    downloadMbps: {
        type: Number,
        min: 0
    },
    uploadMbps: {
        type: Number,
        min: 0
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, { timestamps: true });

wifiPlanSchema.index({ ownerId: 1, siteId: 1, isActive: 1 });

module.exports = mongoose.model('WifiPlan', wifiPlanSchema);