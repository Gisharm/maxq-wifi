'use strict';

const axios = require('axios');

class OmadaController {
    constructor(config) {
        this.baseUrl = (config.baseUrl || '').replace(/\/$/, '');
        this.clientId = config.clientId;
        this.clientSecret = config.clientSecret;
        this.controllerId = config.controllerId;
        this.accessToken = null;
        this.tokenExpiresAt = 0;
    }

    assertConfigured() {
        if (!this.baseUrl || !this.clientId || !this.clientSecret || !this.controllerId) {
            throw new Error('Omada Open API is not configured');
        }
    }

    async getAccessToken() {
        this.assertConfigured();
        if (this.accessToken && Date.now() < this.tokenExpiresAt) {
            return this.accessToken;
        }

        const credentials = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');
        const response = await axios.post(
            `${this.baseUrl}/openapi/authorize/token?grant_type=client_credentials`,
            {},
            { headers: { Authorization: `Basic ${credentials}` } }
        );
        const result = response.data && response.data.result;
        if (response.data.errorCode !== 0 || !result || !result.accessToken) {
            throw new Error(response.data.msg || 'Omada token request failed');
        }

        this.accessToken = result.accessToken;
        this.tokenExpiresAt = Date.now() + Math.max(60, (result.expiresIn || 3600) - 60) * 1000;
        return this.accessToken;
    }

    async request(method, path, data, params) {
        const accessToken = await this.getAccessToken();
        const response = await axios({
            method,
            url: `${this.baseUrl}${path}`,
            data,
            params,
            headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            }
        });
        if (!response.data || response.data.errorCode !== 0) {
            throw new Error(response.data?.msg || 'Omada API request failed');
        }
        return response.data.result;
    }

    endpoint(siteId, suffix) {
        return `/openapi/v1/${encodeURIComponent(this.controllerId)}/sites/${encodeURIComponent(siteId)}${suffix}`;
    }

    async listAuthorizedClients(siteId) {
        const result = await this.request(
            'get',
            this.endpoint(siteId, '/hotspot/authed-records'),
            undefined,
            { page: 1, pageSize: 100 }
        );
        return Array.isArray(result) ? result : result && (result.data || result.records || result.list) || [];
    }

    async authorizeForDuration(siteId, clientMac, durationMinutes) {
        const normalizedMac = clientMac.replace(/[:-]/g, '').match(/.{2}/g).join('-').toUpperCase();
        await this.request(
            'post',
            this.endpoint(siteId, `/hotspot/clients/${encodeURIComponent(normalizedMac)}/auth`),
            {}
        );

        let authRecordId;
        try {
            const records = await this.request(
                'get',
                this.endpoint(siteId, '/hotspot/authed-records'),
                undefined,
                { clientMac: normalizedMac, page: 1, pageSize: 100 }
            );
            const recordList = Array.isArray(records)
                ? records
                : records && (records.data || records.records || records.list) || [];
            const authRecord = recordList.find(record =>
                String(record.clientMac || record.mac || '').replace(/[:-]/g, '').toUpperCase() ===
                normalizedMac.replace(/-/g, '')
            );
            authRecordId = authRecord && (authRecord.id || authRecord.authClientId);
            if (!authRecordId) {
                throw new Error('Omada authorized the client but returned no matching authorization record');
            }

            await this.request(
                'post',
                this.endpoint(siteId, `/hotspot/authed-records/${encodeURIComponent(authRecordId)}/period`),
                { period: durationMinutes * 60 * 1000 }
            );
        } catch (error) {
            if (authRecordId) {
                await this.disconnect(siteId, authRecordId).catch(() => {});
            } else {
                await this.unauthorizeClient(siteId, normalizedMac).catch(() => {});
            }
            throw error;
        }

        return authRecordId;
    }

    async unauthorizeClient(siteId, clientMac) {
        return this.request(
            'post',
            this.endpoint(siteId, `/hotspot/clients/${encodeURIComponent(clientMac)}/unauth`),
            {}
        );
    }

    async disconnect(siteId, authRecordId) {
        return this.request(
            'post',
            this.endpoint(siteId, `/hotspot/authed-records/${encodeURIComponent(authRecordId)}/disconnect`),
            {}
        );
    }
}

module.exports = OmadaController;