import express from 'express';
import crypto from 'crypto';
import bodyParser from 'body-parser';

// Define a basic interface for the Polar.sh webhook payload
// This helps ensure type safety and improves code readability.
interface PolarWebhookData {
    // Data structure can vary significantly based on event type.
    // For a robust implementation, consider specific interfaces for each event.
    [key: string]: any;
}

interface PolarWebhookPayload {
    id: string; // Unique event ID, crucial for Svix signature verification
    type: string; // Event type, e.g., 'payment.succeeded', 'subscription.created'
    data: PolarWebhookData; // Event-specific data
    // Other common fields in Svix webhooks: created_at, api_version, etc.
}

const router = express.Router();

// Middleware to get the raw body for signature verification.
// Polar.sh webhooks, following Svix standard, require the raw body
// to construct the signed payload for HMAC verification.
// The `type` option ensures this middleware only processes JSON requests.
router.use(bodyParser.raw({ type: 'application/json', limit: '2mb' }));

// Retrieve the Polar.sh webhook secret from environment variables.
// It is critical to configure this variable securely in production environments.
// This secret is obtained from your Polar.sh dashboard.
const POLAR_WEBHOOK_SECRET = process.env.POLAR_WEBHOOK_SECRET;

router.post('/polar', async (req, res) => {
    // 1. Ensure the webhook secret is configured on the server.
    // A missing secret indicates a critical server misconfiguration.
    if (!POLAR_WEBHOOK_SECRET) {
        return res.status(500).send('Server-side error: Polar webhook secret not configured.');
    }

    const signatureHeader = req.headers['webhook-signature'];
    const rawBodyBuffer = req.body; // `bodyParser.raw` makes `req.body` a Buffer

    // 2. Validate the presence and type of the webhook signature header.
    if (!signatureHeader || typeof signatureHeader !== 'string') {
        return res.status(400).send('Webhook signature header missing or invalid.');
    }

    let timestamp: string;
    let svixSignature: string;
    try {
        // Svix signature header format: t=<timestamp>,v1=<signature>
        const parts = signatureHeader.split(',');
        timestamp = parts.find(p => p.startsWith('t='))?.substring(2) || '';
        svixSignature = parts.find(p => p.startsWith('v1='))?.substring(3) || '';

        if (!timestamp || !svixSignature) {
            throw new Error('Missing timestamp (t=) or signature (v1=) components.');
        }
    } catch (error) {
        return res.status(400).send('Invalid webhook signature header format.');
    }

    // 3. Convert raw body buffer to string for parsing and signature verification.
    const bodyString = rawBodyBuffer.toString('utf8');

    // 4. Optional but highly recommended: Check timestamp freshness to mitigate replay attacks.
    // Webhooks older than a defined threshold (e.g., 5 minutes) should be rejected.
    const FIVE_MINUTES_IN_MS = 5 * 60 * 1000;
    const now = Date.now();
    const signatureTime = parseInt(timestamp, 10) * 1000; // Convert seconds to milliseconds

    if (Math.abs(now - signatureTime) > FIVE_MINUTES_IN_MS) {
        return res.status(400).send('Webhook timestamp is too old or in the future (potential replay attack).');
    }

    let parsedBody: PolarWebhookPayload;
    try {
        // 5. Parse the JSON payload after security checks.
        parsedBody = JSON.parse(bodyString);
    } catch (error) {
        return res.status(400).send('Invalid JSON payload in webhook body.');
    }

    // 6. Extract the unique message ID from the payload.
    // Svix-based webhooks typically include an `id` field in the top-level payload.
    const msgId = parsedBody.id;
    if (!msgId) {
        return res.status(400).send('Webhook payload missing message ID (parsedBody.id).');
    }

    // 7. CRITICAL: Construct the signed payload string exactly as specified by Svix:
    // `msg_id.timestamp.payload` where `payload` is the raw request body string.
    const signedPayload = `${msgId}.${timestamp}.${bodyString}`;

    // 8. Calculate the expected signature using HMAC-SHA256.
    // Svix secrets are typically base64 encoded, so decode the secret first.
    const expectedSignature = crypto
        .createHmac('sha256', Buffer.from(POLAR_WEBHOOK_SECRET, 'base64'))
        .update(signedPayload)
        .digest('base64');

    // 9. Compare the calculated signature with the one from the header
    // using a timing-safe comparison to prevent timing attacks.
    const isValid = crypto.timingSafeEqual(
        Buffer.from(expectedSignature, 'base64'),
        Buffer.from(svixSignature, 'base64')
    );

    if (!isValid) {
        return res.status(401).send('Webhook signature verification failed (signatures do not match).');
    }

    // --- Webhook signature verified successfully! ---
    // Now, process the event based on its type.
    try {
        switch (parsedBody.type) {
            case 'payment.succeeded':
                // Handle successful payment event.
                // Example: Update order status, credit user account, trigger fulfillment.
                // const paymentId = parsedBody.data.id;
                // const amount = parsedBody.data.amount;
                // Your business logic for successful payments goes here.
                break;
            case 'subscription.created':
                // Handle new subscription event.
                // Example: Provision user access to premium features, send welcome email.
                // const userId = parsedBody.data.user_id;
                // Your business logic for new subscriptions goes here.
                break;
            case 'issue.pledged':
            case 'issue.pledge_created':
                // Handle Polar.sh specific events like pledges.
                // Example: Update a UI, send a notification related to a pledge.
                // const pledgeId = parsedBody.data.id;
                // Your business logic for new pledges goes here.
                break;
            case 'payment.failed':
            case 'payment.disputed':
                // Handle payment failures or disputes.
                // Example: Notify user, mark order as problematic.
                break;
            case 'subscription.cancelled':
                // Handle subscription cancellations.
                // Example: Revoke premium access, update user status.
                break;
            default:
                // Gracefully handle or log unrecognised event types.
                // For a sandbox environment, logging might be sufficient.
                // In production, ensure all expected events are handled.
                break;
        }

        // 10. Acknowledge successful receipt and processing of the webhook.
        // A 2xx status code tells the sender not to retry.
        res.status(200).send('OK');
    } catch (error: any) {
        // 11. If an error occurs during event processing, return 500.
        // This signals the webhook sender (Polar.sh) to potentially retry the event later.
        // Avoid exposing sensitive error details to the public.
        res.status(500).send('Error processing webhook event.');
    }
});

export default router;