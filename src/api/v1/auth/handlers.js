// src/api/v1/auth/handlers.js
'use strict';

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const Boom = require('@hapi/boom');
const User = require('../../../models/user');
const { logger } = require('../../../core/utils/logger');

const generateTokens = (user) => {
    const accessToken = jwt.sign(
        { id: user._id, email: user.email, role: user.role, mustChangePassword: Boolean(user.mustChangePassword) },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
    );
    
    const refreshToken = jwt.sign(
        { id: user._id },
        process.env.JWT_REFRESH_SECRET,
        { expiresIn: '7d' }
    );
    
    return { accessToken, refreshToken };
};

exports.ensureBootstrapAdmin = async () => {
    const email = (process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim().toLowerCase();
    const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;

    if (!email && !password) return;
    if (!email || !password) {
        throw new Error('BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD must both be configured');
    }
    if (password.length < 16) {
        throw new Error('BOOTSTRAP_ADMIN_PASSWORD must be at least 16 characters long');
    }

    if (await User.findOne({ email })) return;

    const user = new User({
        name: (process.env.BOOTSTRAP_ADMIN_NAME || 'Wi-Fi Administrator').trim(),
        email,
        password: await bcrypt.hash(password, 10),
        role: 'admin',
        mustChangePassword: true
    });

    try {
        await user.save();
        logger.info('Bootstrap administrator created; password change required at first login', { email });
    } catch (error) {
        if (error.code === 11000) return;
        throw error;
    }
};

exports.register = async (request, h) => {
    try {
        const { name, email, password } = request.payload;
        
        // Check if user already exists
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return Boom.conflict('Email already registered');
        }
        
        // Hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        
        // Create new user
        const user = new User({
            name,
            email,
            password: hashedPassword
        });
        
        await user.save();
        
        // Generate tokens
        const tokens = generateTokens(user);
        
        return h.response({
            success: true,
            message: 'User registered successfully',
            user: {
                id: user._id,
                name: user.name,
                email: user.email
            },
            tokens
        }).code(201);
    } catch (error) {
        logger.error('Error in register handler', { error: error.message });
        return Boom.badImplementation('Error registering user');
    }
};

exports.login = async (request, h) => {
    try {
        const { email, password } = request.payload;
        
        // Find user by email
        const user = await User.findOne({ email }).select('+password');
        if (!user) {
            return Boom.unauthorized('Invalid credentials');
        }
        
        // Check if user is active
        if (!user.isActive) {
            return Boom.forbidden('Account is disabled');
        }
        
        // Verify password
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return Boom.unauthorized('Invalid credentials');
        }
        
        // Update last login
        user.lastLogin = new Date();
        await user.save();
        
        // Generate tokens
        const tokens = generateTokens(user);
        
        return h.response({
            success: true,
            message: 'Login successful',
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                mustChangePassword: Boolean(user.mustChangePassword)
            },
            tokens
        });
    } catch (error) {
        logger.error('Error in login handler', { error: error.message });
        return Boom.badImplementation('Error logging in');
    }
};

exports.refreshToken = async (request, h) => {
    try {
        const { refreshToken } = request.payload;
        
        // Verify refresh token
        const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
        
        // Find user by ID
        const user = await User.findById(decoded.id);
        if (!user) {
            return Boom.unauthorized('Invalid token');
        }
        
        // Check if user is active
        if (!user.isActive) {
            return Boom.forbidden('Account is disabled');
        }
        
        // Generate new tokens
        const tokens = generateTokens(user);
        
        return h.response({
            success: true,
            tokens
        });
    } catch (error) {
        logger.error('Error in refreshToken handler', { error: error.message });
        return Boom.unauthorized('Invalid or expired token');
    }
};

exports.forgotPassword = async (request, h) => {
    try {
        const { email } = request.payload;
        
        // Find user by email
        const user = await User.findOne({ email });
        if (!user) {
            // Don't reveal if email exists or not
            return h.response({
                success: true,
                message: 'If your email is registered, you will receive a password reset link'
            });
        }
        
        // Generate reset token
        const resetToken = crypto.randomBytes(32).toString('hex');
        user.resetPasswordToken = resetToken;
        user.resetPasswordExpires = Date.now() + 3600000; // 1 hour
        
        await user.save();
        
        // Send email with reset link
        // Note: Implement email service integration here
        logger.info('Password reset requested', { email });
        
        return h.response({
            success: true,
            message: 'If your email is registered, you will receive a password reset link'
        });
    } catch (error) {
        logger.error('Error in forgotPassword handler', { error: error.message });
        return Boom.badImplementation('Error processing your request');
    }
};

exports.resetPassword = async (request, h) => {
    try {
        const { token, password } = request.payload;
        
        // Find user by reset token
        const user = await User.findOne({
            resetPasswordToken: token,
            resetPasswordExpires: { $gt: Date.now() }
        });
        
        if (!user) {
            return Boom.badRequest('Invalid or expired token');
        }
        
        // Hash new password
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(password, salt);
        user.resetPasswordToken = undefined;
        user.resetPasswordExpires = undefined;
        
        await user.save();
        
        return h.response({
            success: true,
            message: 'Password reset successful'
        });
    } catch (error) {
        logger.error('Error in resetPassword handler', { error: error.message });
        return Boom.badImplementation('Error resetting password');
    }
};

exports.listAdminUsers = async (request, h) => {
    try {
        if (request.auth.credentials.role !== 'admin') {
            return Boom.forbidden('Admin access required');
        }

        const users = await User.find({}).sort({ createdAt: -1 });
        return h.response({
            success: true,
            data: users.map(user => ({
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                isActive: Boolean(user.isActive),
                createdAt: user.createdAt,
                lastLogin: user.lastLogin
            }))
        });
    } catch (error) {
        logger.error('Error listing admin users', { error: error.message });
        return Boom.badImplementation('Error listing users');
    }
};

exports.createAdminUser = async (request, h) => {
    try {
        if (request.auth.credentials.role !== 'admin') {
            return Boom.forbidden('Admin access required');
        }

        const { name, email, password, role } = request.payload;
        const normalizedRole = ['user', 'admin'].includes(role) ? role : 'user';
        const existingUser = await User.findOne({ email: email.toLowerCase() });
        if (existingUser) {
            return Boom.conflict('Email already in use');
        }

        const user = new User({
            name,
            email: email.toLowerCase(),
            password: await bcrypt.hash(password, 10),
            role: normalizedRole,
            mustChangePassword: true,
            isActive: true
        });

        await user.save();

        return h.response({
            success: true,
            message: 'User account created',
            data: {
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                isActive: user.isActive
            }
        }).code(201);
    } catch (error) {
        logger.error('Error creating admin user', { error: error.message });
        return Boom.badImplementation('Error creating user');
    }
};

exports.toggleAdminUserStatus = async (request, h) => {
    try {
        if (request.auth.credentials.role !== 'admin') {
            return Boom.forbidden('Admin access required');
        }

        const user = await User.findById(request.params.userId);
        if (!user) {
            return Boom.notFound('User not found');
        }

        user.isActive = Boolean(request.payload.isActive);
        await user.save();

        return h.response({
            success: true,
            message: `User ${user.isActive ? 'enabled' : 'disabled'}`,
            data: {
                _id: user._id,
                name: user.name,
                email: user.email,
                isActive: user.isActive
            }
        });
    } catch (error) {
        logger.error('Error toggling user status', { error: error.message });
        return Boom.badImplementation('Error updating user status');
    }
};

exports.getProfile = async (request, h) => {
    try {
        const user = await User.findById(request.auth.credentials.id);
        if (!user) {
            return Boom.notFound('User not found');
        }
        
        return h.response({
            success: true,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                mustChangePassword: Boolean(user.mustChangePassword),
                mpesaConfig: {
                    environment: user.mpesaConfig?.environment,
                    shortCode: user.mpesaConfig?.shortCode,
                    initiatorName: user.mpesaConfig?.initiatorName,
                    callbackBaseUrl: user.mpesaConfig?.callbackBaseUrl
                },
                webhookConfig: {
                    endpoints: user.webhookConfig?.endpoints
                },
                createdAt: user.createdAt,
                lastLogin: user.lastLogin
            }
        });
    } catch (error) {
        logger.error('Error in getProfile handler', { error: error.message });
        return Boom.badImplementation('Error fetching profile');
    }
};

exports.updateMpesaConfig = async (request, h) => {
    try {
        const user = await User.findById(request.auth.credentials.id)
            .select('+mpesaConfig.consumerKey +mpesaConfig.consumerSecret +mpesaConfig.passKey');
        if (!user) {
            return Boom.notFound('User not found');
        }

        user.mpesaConfig.environment = request.payload.environment;
        user.mpesaConfig.consumerKey = request.payload.consumerKey;
        user.mpesaConfig.consumerSecret = request.payload.consumerSecret;
        user.mpesaConfig.shortCode = request.payload.shortCode;
        user.mpesaConfig.passKey = request.payload.passKey;
        if (request.payload.callbackBaseUrl) {
            user.mpesaConfig.callbackBaseUrl = request.payload.callbackBaseUrl.replace(/\/$/, '');
        }
        await user.save();

        return h.response({
            success: true,
            message: 'M-Pesa configuration saved',
            data: {
                environment: user.mpesaConfig.environment,
                shortCode: user.mpesaConfig.shortCode,
                callbackBaseUrl: user.mpesaConfig.callbackBaseUrl
            }
        });
    } catch (error) {
        logger.error('Error updating M-Pesa configuration', { error: error.message });
        return Boom.badImplementation('Error saving M-Pesa configuration');
    }
};

exports.updateProfile = async (request, h) => {
    try {
        const { name, email, currentPassword, newPassword } = request.payload;
        
        const user = await User.findById(request.auth.credentials.id).select('+password');
        if (!user) {
            return Boom.notFound('User not found');
        }
        
        // Update basic info
        if (name) user.name = name;
        
        // Update email if provided and different
        if (email && email !== user.email) {
            const existingUser = await User.findOne({ email });
            if (existingUser) {
                return Boom.conflict('Email already in use');
            }
            user.email = email;
        }
        
        // Update password if provided
        if (newPassword) {
            if (user.mustChangePassword && await bcrypt.compare(newPassword, user.password)) {
                return Boom.badRequest('Choose a new password different from the temporary password');
            }

            // Verify current password
            const isMatch = await bcrypt.compare(currentPassword, user.password);
            if (!isMatch) {
                return Boom.unauthorized('Current password is incorrect');
            }
            
            // Hash new password
            const salt = await bcrypt.genSalt(10);
            user.password = await bcrypt.hash(newPassword, salt);
            user.mustChangePassword = false;
        }
        
        await user.save();
        
        const response = {
            success: true,
            message: 'Profile updated successfully',
            user: {
                id: user._id,
                name: user.name,
                email: user.email
            }
        };
        if (newPassword) response.tokens = generateTokens(user);

        return h.response(response);
    } catch (error) {
        logger.error('Error in updateProfile handler', { error: error.message });
        return Boom.badImplementation('Error updating profile');
    }
};