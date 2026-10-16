'use strict';

const mongoose = require('mongoose');

const siteSchema = new mongoose.Schema({
    ownerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    ssidName: {
        type: String,
        trim: true
    },
    code: {
        type: String,
        required: true,
        trim: true,
        uppercase: true
    },
    omadaSiteId: {
        type: String,
        trim: true
    },
    address: {
        type: String,
        trim: true
    },
    location: {
        latitude: Number,
        longitude: Number
    },
    timezone: {
        type: String,
        default: 'UTC'
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, { timestamps: true });

siteSchema.index({ ownerId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model('Site', siteSchema);