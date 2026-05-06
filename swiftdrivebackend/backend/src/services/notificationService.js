/**
 * NOTIFICATION DELIVERY SERVICE
 * 
 * Handles all notification delivery mechanisms:
 * - Firebase Cloud Messaging (FCM) for push notifications (Flutter)
 * - In-app notifications (database stored)
 * - Email notifications (SendGrid - optional)
 * - SMS notifications (Twilio - optional)
 * 
 * NOTE: For Flutter app, Firebase Cloud Messaging is primary delivery method
 */

const { Notification } = require('../models');
const admin = require('firebase-admin');

// ==================== INITIALIZATION ====================

let firebaseInitialized = false;

/**
 * Initialize Firebase Admin SDK
 * Uses FIREBASE_CREDENTIALS environment variable or config file
 */
const initializeFirebase = () => {
    if (firebaseInitialized) return true;

    try {
        // Check if Firebase is already initialized by other services
        if (!admin.apps.length) {
            const credentialsPath = process.env.FIREBASE_CREDENTIALS_PATH;
            if (!credentialsPath) {
                console.warn('Firebase credentials path not configured - push notifications disabled');
                return false;
            }

            const serviceAccount = require(credentialsPath);
            admin.initializeApp({
                credential: admin.credential.cert(serviceAccount)
            });
        }

        firebaseInitialized = true;
        return true;
    } catch (error) {
        console.warn('Firebase initialization failed:', error.message);
        return false;
    }
};

// ==================== NOTIFICATION CREATION ====================

/**
 * Create notification record in database
 * Called after every event that should generate a notification
 * 
 * @param {string} recipientId - User/Owner/Admin ID
 * @param {string} recipientModel - 'User' | 'Owner' | 'Admin'
 * @param {string} type - Notification type enum
 * @param {string} title - Notification title
 * @param {string} message - Notification message
 * @param {Object} options - Additional options
 * @param {Object} options.relatedEntity - { entityType, entityId }
 * @param {Object} options.action - { label, url, type }
 * @param {string} options.priority - 'low' | 'normal' | 'high' | 'urgent'
 * @returns {Promise<Notification>} Created notification
 */
const createNotification = async (recipientId, recipientModel, type, title, message, options = {}) => {
    try {
        const notification = await Notification.create({
            recipient: {
                id: recipientId,
                model: recipientModel
            },
            type,
            title,
            message,
            relatedEntity: options.relatedEntity || null,
            action: options.action || null,
            priority: options.priority || 'normal',
            channels: {
                inApp: { sent: false },
                email: { sent: false },
                sms: { sent: false },
                push: { sent: false }
            },
            expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days
        });

        return notification;
    } catch (error) {
        console.error('Failed to create notification:', error);
        throw error;
    }
};

// ==================== IN-APP NOTIFICATIONS ====================

/**
 * Mark notification as sent (in-app)
 * @param {string} notificationId - Notification ID
 * @returns {Promise<Notification>}
 */
const markInAppAsSent = async (notificationId) => {
    try {
        return await Notification.findByIdAndUpdate(
            notificationId,
            {
                'channels.inApp.sent': true,
                'channels.inApp.sentAt': new Date()
            },
            { new: true }
        );
    } catch (error) {
        console.error('Failed to mark in-app notification as sent:', error);
    }
};

/**
 * Mark notification as read
 * @param {string} notificationId - Notification ID
 * @returns {Promise<Notification>}
 */
const markAsRead = async (notificationId) => {
    try {
        return await Notification.findByIdAndUpdate(
            notificationId,
            {
                isRead: true,
                readAt: new Date()
            },
            { new: true }
        );
    } catch (error) {
        console.error('Failed to mark notification as read:', error);
    }
};

// ==================== PUSH NOTIFICATIONS (FIREBASE) ====================

/**
 * Send push notification via Firebase Cloud Messaging
 * Used for Flutter mobile app
 * 
 * @param {string} deviceToken - FCM device token from mobile app
 * @param {string} title - Push notification title
 * @param {string} message - Push notification body
 * @param {Object} data - Additional data payload
 * @returns {Promise<boolean>} Success status
 */
const sendPushNotification = async (deviceToken, title, message, data = {}) => {
    try {
        if (!initializeFirebase()) {
            console.warn('Firebase not initialized - push notification skipped');
            return false;
        }

        // Construct FCM message
        const fcmMessage = {
            notification: {
                title: title.substring(0, 200), // FCM limit
                body: message.substring(0, 4000) // FCM limit
            },
            data: {
                ...data,
                sentAt: new Date().toISOString()
            },
            android: {
                priority: data.priority === 'urgent' ? 'high' : 'normal',
                notification: {
                    sound: 'default',
                    clickAction: 'FLUTTER_NOTIFICATION_CLICK'
                }
            },
            apns: {
                payload: {
                    aps: {
                        alert: {
                            title,
                            body: message
                        },
                        sound: 'default'
                    }
                }
            }
        };

        // Send via FCM
        const response = await admin.messaging().send({
            token: deviceToken,
            ...fcmMessage
        });

        console.log('Push notification sent:', response);
        return true;
    } catch (error) {
        console.error('Failed to send push notification:', error);
        return false;
    }
};

/**
 * Send multi-cast push notification to multiple devices
 * @param {string[]} deviceTokens - Array of FCM device tokens
 * @param {string} title - Notification title
 * @param {string} message - Notification message
 * @param {Object} data - Data payload
 * @returns {Promise<{successCount: number, failureCount: number}>}
 */
const sendMulticastPushNotification = async (deviceTokens, title, message, data = {}) => {
    try {
        if (!initializeFirebase()) {
            console.warn('Firebase not initialized - multicast push skipped');
            return { successCount: 0, failureCount: deviceTokens.length };
        }

        const fcmMessage = {
            notification: {
                title: title.substring(0, 200),
                body: message.substring(0, 4000)
            },
            data: {
                ...data,
                sentAt: new Date().toISOString()
            }
        };

        const response = await admin.messaging().sendMulticast({
            tokens: deviceTokens,
            ...fcmMessage
        });

        console.log(`Push notifications sent: ${response.successCount} success, ${response.failureCount} failures`);
        return {
            successCount: response.successCount,
            failureCount: response.failureCount
        };
    } catch (error) {
        console.error('Failed to send multicast push notification:', error);
        return { successCount: 0, failureCount: deviceTokens.length };
    }
};

/**
 * Subscribe user to notification topic
 * Used for broadcast notifications to groups
 * 
 * @param {string[]} deviceTokens - FCM device tokens
 * @param {string} topic - Topic name (e.g., 'all_users', 'damage_alerts')
 * @returns {Promise<boolean>}
 */
const subscribeToTopic = async (deviceTokens, topic) => {
    try {
        if (!initializeFirebase()) return false;

        await admin.messaging().subscribeToTopic(deviceTokens, topic);
        console.log(`Subscribed to topic: ${topic}`);
        return true;
    } catch (error) {
        console.error('Failed to subscribe to topic:', error);
        return false;
    }
};

/**
 * Send notification to topic
 * Broadcasts to all users subscribed to topic
 * 
 * @param {string} topic - Topic name
 * @param {string} title - Notification title
 * @param {string} message - Notification message
 * @param {Object} data - Data payload
 * @returns {Promise<boolean>}
 */
const sendNotificationToTopic = async (topic, title, message, data = {}) => {
    try {
        if (!initializeFirebase()) return false;

        const fcmMessage = {
            notification: {
                title: title.substring(0, 200),
                body: message.substring(0, 4000)
            },
            data: {
                ...data,
                sentAt: new Date().toISOString()
            }
        };

        const response = await admin.messaging().sendToTopic(topic, fcmMessage);
        console.log(`Topic notification sent: ${response}`);
        return true;
    } catch (error) {
        console.error('Failed to send topic notification:', error);
        return false;
    }
};

// ==================== EMAIL NOTIFICATIONS ====================

/**
 * Send email notification
 * NOTE: Requires SendGrid API key in environment variables
 * 
 * @param {string} emailAddress - Recipient email
 * @param {string} title - Email subject
 * @param {string} message - Email body
 * @param {Object} options - Additional options
 * @returns {Promise<boolean>}
 */
const sendEmailNotification = async (emailAddress, title, message, options = {}) => {
    try {
        if (!process.env.SENDGRID_API_KEY) {
            console.warn('SendGrid not configured - email notification skipped');
            return false;
        }

        const sgMail = require('@sendgrid/mail');
        sgMail.setApiKey(process.env.SENDGRID_API_KEY);

        const msg = {
            to: emailAddress,
            from: process.env.SENDGRID_FROM_EMAIL || 'noreply@swiftdrive.com',
            subject: title,
            html: options.htmlTemplate || `<p>${message}</p>`,
            replyTo: options.replyTo || undefined
        };

        await sgMail.send(msg);
        console.log(`Email sent to ${emailAddress}`);
        return true;
    } catch (error) {
        console.error('Failed to send email:', error);
        return false;
    }
};

// ==================== SMS NOTIFICATIONS ====================

/**
 * Send SMS notification
 * NOTE: Requires Twilio credentials in environment variables
 * 
 * @param {string} phoneNumber - Recipient phone number (E.164 format)
 * @param {string} message - SMS message body
 * @returns {Promise<boolean>}
 */
const sendSmsNotification = async (phoneNumber, message) => {
    try {
        if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) {
            console.warn('Twilio not configured - SMS notification skipped');
            return false;
        }

        const twilio = require('twilio');
        const client = twilio(
            process.env.TWILIO_ACCOUNT_SID,
            process.env.TWILIO_AUTH_TOKEN
        );

        await client.messages.create({
            from: process.env.TWILIO_PHONE_NUMBER,
            to: phoneNumber,
            body: message.substring(0, 160) // SMS limit
        });

        console.log(`SMS sent to ${phoneNumber}`);
        return true;
    } catch (error) {
        console.error('Failed to send SMS:', error);
        return false;
    }
};

// ==================== BULK OPERATIONS ====================

/**
 * Send notification through all enabled channels
 * Used for important notifications (account suspension, damage reports, etc.)
 * 
 * @param {Object} recipient - Recipient user/owner/admin document
 * @param {string} title - Notification title
 * @param {string} message - Notification message
 * @param {Object} options - Additional options
 * @returns {Promise<Object>} Delivery status
 */
const sendNotificationViaAllChannels = async (recipient, title, message, options = {}) => {
    const results = {
        inApp: false,
        push: false,
        email: false,
        sms: false
    };

    try {
        // In-app notification (always sent)
        const notification = await createNotification(
            recipient._id,
            recipient.constructor.modelName,
            options.type || 'system_alert',
            title,
            message,
            options
        );
        results.inApp = await markInAppAsSent(notification._id) ? true : false;

        // Push notification if recipient has deviceToken (Flutter)
        if (recipient.deviceToken && recipient.notifications?.push !== false) {
            results.push = await sendPushNotification(
                recipient.deviceToken,
                title,
                message,
                { priority: options.priority || 'normal' }
            );
        }

        // Email notification if enabled
        if (recipient.notifications?.email !== false && recipient.email) {
            results.email = await sendEmailNotification(recipient.email, title, message, options);
        }

        // SMS notification if enabled
        if (recipient.notifications?.sms !== false && recipient.phone) {
            results.sms = await sendSmsNotification(recipient.phone, message);
        }

        return results;
    } catch (error) {
        console.error('Failed to send notification via all channels:', error);
        return results;
    }
};

// ==================== EXPORTS ====================

module.exports = {
    // Initialization
    initializeFirebase,

    // Notification creation
    createNotification,

    // In-app
    markInAppAsSent,
    markAsRead,

    // Push notifications (Firebase)
    sendPushNotification,
    sendMulticastPushNotification,
    subscribeToTopic,
    sendNotificationToTopic,

    // Email
    sendEmailNotification,

    // SMS
    sendSmsNotification,

    // Bulk operations
    sendNotificationViaAllChannels
};
