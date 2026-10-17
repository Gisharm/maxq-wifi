# MPESA Connect

[![npm version](https://img.shields.io/npm/v/mpesa-connect.svg)](https://www.npmjs.com/package/mpesa-connect)
[![License](https://img.shields.io/npm/l/mpesa-connect.svg)](https://github.com/yourusername/mpesa-connect/blob/main/LICENSE)
[![Build Status](https://img.shields.io/travis/yourusername/mpesa-connect.svg)](https://travis-ci.org/yourusername/mpesa-connect)

A powerful, developer-friendly middleware for Safaricom's MPESA payment APIs. MPESA Connect provides a simplified interface to integrate mobile payments into your applications without the complexity of dealing with the raw MPESA APIs.

## 🚀 Features

- **Simplified API Integration**: Clean, RESTful endpoints for all MPESA operations
- **Authentication Handling**: Automatic OAuth token management
- **Comprehensive Coverage**: Support for STK Push, C2B, B2C, and more
- **Robust Error Handling**: Detailed error messages and logging
- **Webhook Management**: Easy configuration of callback URLs and processing
- **Transaction Tracking**: Built-in transaction status tracking
- **Flexible Deployment**: Use as a standalone service (middleware)

## 📦 Installation

<!-- ### As an npm package

```bash
npm install mpesa-connect
``` -->

### As a standalone service

```bash
# Clone the repository
git clone https://github.com/sainingo/mpesa-connect.git

# Install dependencies
cd mpesa-connect
npm ci

# Configure environment variables
# PowerShell
Copy-Item .env.example .env
# macOS/Linux: cp .env.example .env

# Start the server
npm start
```

## ⚙️ Configuration

Before starting the server, make MongoDB available locally or use a MongoDB Atlas connection string. The server connects to MongoDB before it listens for requests.

Create `.env` from `.env.example` and set the values for your environment:

```dotenv
# Server Configuration
PORT=3000
HOST=0.0.0.0
NODE_ENV=development

# Database
MONGO_URI=mongodb://127.0.0.1:27017/mpesa_connect_dev

# Security
JWT_SECRET=replace-with-a-long-random-secret
JWT_REFRESH_SECRET=replace-with-a-different-long-random-secret

# M-Pesa API URLs
MPESA_SANDBOX_URL=https://sandbox.safaricom.co.ke
MPESA_PROD_URL=https://api.safaricom.co.ke

# Optional fallback callback base URL; use a public HTTPS URL for M-Pesa callbacks
DEFAULT_CALLBACK_URL=https://your-public-host.example
```

`MONGO_URI` must point to a running database. For local MongoDB, start the MongoDB service before running the app. Keep `.env` and all credentials out of source control.

### Production Deployment

MongoDB Atlas can host the database, but it does not run this Node.js API. Deploy the API to an application host such as Render, and set `MONGO_URI` there to the Atlas connection string. This repository includes a `render.yaml` Blueprint for the API service; choose **New Blueprint Instance** in Render and provide the values it requests.

For MongoDB Atlas:

1. Create a database user with access limited to this application's database.
2. Configure Atlas Network Access to permit connections from the API host. Prefer the host's fixed outbound IP addresses; avoid allowing `0.0.0.0/0` unless there is no narrower option.
3. Copy the Atlas `mongodb+srv://` connection string into the API host's `MONGO_URI` secret, replacing its username, password, and database name. URL-encode special characters in the credentials.

Set `DEFAULT_CALLBACK_URL` to the API's public HTTPS origin so M-Pesa can reach its callback endpoints. Set `CORS_ORIGINS` to a comma-separated list of browser frontend origins, with no trailing paths; leave it empty if browser cross-origin requests are not needed. The production service requires separate `JWT_SECRET` and `JWT_REFRESH_SECRET` values, each at least 32 characters; the Render Blueprint generates these. Keep all credentials in the host's secret environment settings, not in source control.

The host should run `npm ci` to build and `npm start` to start the service. Its health check is `GET /health`; it returns HTTP 200 only when MongoDB is connected. Configure Daraja with the callback URLs under your public origin, and use the live M-Pesa environment only after the Safaricom production credentials and callback registrations are ready. Back up the Atlas database and monitor the host's application logs before accepting real payments.

Start the Hapi server from the project directory:

```bash
npm start
```

Check that it is running by opening `http://localhost:3000/`. A successful response is JSON with `status: "success"` and `message: "MPESA Connect API is running"`.

### Configure M-Pesa Sandbox Credentials

M-Pesa consumer keys and the passkey are saved to an operator account through the API; they are not read from the `.env` variables shown above. Register an operator, then log in to receive an access token:

```bash
curl -X POST http://localhost:3000/api/v1/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Wi-Fi Operator","email":"operator@example.com","password":"ChangeThisPassword1!","confirmPassword":"ChangeThisPassword1!"}'

curl -X POST http://localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"operator@example.com","password":"ChangeThisPassword1!"}'
```

Use the returned `tokens.accessToken` as `ACCESS_TOKEN`, then save the sandbox credentials. Use the shortcode and passkey provided for your Daraja sandbox app. The callback base URL should be reachable over public HTTPS (for local testing, use a tunnel); the server appends `/api/v1/stk/callback` to it.

```bash
curl -X PUT http://localhost:3000/api/v1/auth/me/mpesa-config \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer ACCESS_TOKEN' \
  -d '{"environment":"sandbox","consumerKey":"YOUR_SANDBOX_CONSUMER_KEY","consumerSecret":"YOUR_SANDBOX_CONSUMER_SECRET","shortCode":"YOUR_SANDBOX_SHORTCODE","passKey":"YOUR_SANDBOX_PASSKEY","callbackBaseUrl":"https://your-public-host.example"}'
```

## 🔧 Usage

<!-- ### As an npm package

```javascript
// Initialize the client
const { MpesaConnect } = require('mpesa-connect');

const mpesa = new MpesaConnect({
  consumerKey: 'your_consumer_key',
  consumerSecret: 'your_consumer_secret',
  shortCode: 'your_shortcode',
  passkey: 'your_passkey',
  environment: 'sandbox' // or 'production'
});

// STK Push Example
async function initiatePayment() {
  try {
    const result = await mpesa.stkPush({
      amount: 1,
      phoneNumber: '254712345678',
      accountReference: 'Test',
      transactionDesc: 'Test Payment'
    });
    
    console.log('Payment initiated:', result);
  } catch (error) {
    console.error('Payment failed:', error);
  }
}

// C2B Registration Example
async function registerUrls() {
  try {
    const result = await mpesa.c2b.registerUrls({
      ValidationURL: 'https://example.com/validation',
      ConfirmationURL: 'https://example.com/confirmation',
      ResponseType: 'Completed'
    });
    
    console.log('URLs registered:', result);
  } catch (error) {
    console.error('Registration failed:', error);
  }
}
``` -->

### As a standalone service

#### STK Push

```bash
curl -X POST http://localhost:3000/api/v1/stk/push \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_API_KEY' \
  -d '{
    "phoneNumber": "254712345678",
    "amount": 1,
    "accountReference": "Test",
    "transactionDesc": "Test Payment"
  }'
```

#### B2C Payment

```bash
curl -X POST http://localhost:3000/api/v1/b2c/payment \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_API_KEY' \
  -d '{
    "phoneNumber": "254712345678",
    "amount": 1,
    "occasion": "Promotion",
    "remarks": "Promotion payment"
  }'
```

## 🔄 API Reference

### STK Push

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/stk/push` | POST | Initiate STK Push prompt |
| `/api/v1/stk/query` | POST | Query STK Push transaction status |

### C2B

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/c2b/register` | POST | Register validation and confirmation URLs |
| `/api/v1/c2b/simulate` | POST | Simulate C2B transaction (sandbox only) |

### B2C

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/b2c/payment` | POST | Send money to customer |
| `/api/v1/b2c/status` | POST | Query B2C transaction status |

### Authentication

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/auth/token` | GET | Get OAuth token (for testing) |
| `/api/v1/auth/register` | POST | Register API user |
| `/api/v1/auth/login` | POST | Login to get API key |

## Wi-Fi Billing Foundation

The API now supports multiple premises under one operator account. A site represents a premises, and Wi-Fi plans belong to a site. All site and plan endpoints require the JWT returned by `/api/v1/auth/login`.

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/sites` | GET | List your premises |
| `/api/v1/sites` | POST | Create a premises with a unique account-level code |
| `/api/v1/sites/{siteId}/plans` | GET | List plans for a premises |
| `/api/v1/sites/{siteId}/plans` | POST | Add a timed plan with price, currency, and optional speed limits |

Create a site:

```bash
curl -X POST http://localhost:3000/api/v1/sites \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_ACCESS_TOKEN' \
  -d '{"name":"Central premises","code":"CENTRAL","ssidName":"Guest Wi-Fi","address":"Example address","omadaSiteId":"OMADA_SITE_ID"}'
```

Create a plan using the returned site ID:

```bash
curl -X POST http://localhost:3000/api/v1/sites/SITE_ID/plans \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_ACCESS_TOKEN' \
  -d '{"name":"1 hour","price":10,"currency":"KES","durationMinutes":60,"downloadMbps":10,"uploadMbps":2}'
```

### Set Up an Omada AP and Customer Bundles

Complete these steps for each premises. Omada Controller menu names vary slightly by controller version.

1. **Adopt the access point.** Connect the EAP to a PoE switch or injector and the network used by your Omada Software Controller. In the controller, adopt the pending EAP and wait until it is connected. Make sure the site has a working gateway, DHCP, DNS, and internet access. Create a guest WLAN/SSID and assign it to the EAPs that should broadcast it.

2. **Enable the Omada Open API.** In the controller settings, enable Open API and create an application/client. Record its client ID, client secret, controller ID, and the controller's Omada site ID. The Omada site ID is not the MongoDB site ID created in the next step.

3. **Connect Render to the controller.** In the Render web service's Environment settings, set `OMADA_BASE_URL`, `OMADA_CLIENT_ID`, `OMADA_CLIENT_SECRET`, and `OMADA_CONTROLLER_ID`. `OMADA_BASE_URL` is the controller's HTTPS base address, including a non-default port if needed, but without an `/openapi` path. The controller must be reachable from Render. If it is only on a private LAN, set up secure network connectivity such as a VPN or tunnel; do not expose the controller's administration interface directly to the public internet. Restart/redeploy the service after changing environment variables.

4. **Create the billing site.** In `/admin`, use **Add a location** to enter the premises name, a unique account-level code, the displayed SSID, and the Omada site ID from step 2. The form calls `POST /api/v1/sites` and selects the new location for bundle setup. The Omada site ID connects the app to the controller; the API's returned MongoDB site ID is used in the customer portal URL. The Omada site ID is optional for creating bundles, but required for controller authorization and device management.

5. **Create a bundle.** In `/admin`, select the location and submit a bundle name, whole-number KES price, and duration in minutes. The dashboard creates it through `POST /api/v1/sites/{MONGO_SITE_ID}/plans`. You can also call that endpoint directly with the operator's bearer token and this JSON body:

   ```json
   {
     "name": "1 hour",
     "price": 50,
     "currency": "KES",
     "durationMinutes": 60,
     "isActive": true
   }
   ```

   M-Pesa checkout currently requires a positive whole-number price in KES. `downloadMbps` and `uploadMbps` are accepted as optional plan fields, but this integration does not currently apply those speed limits to Omada; the purchased duration is enforced.

6. **Configure operator M-Pesa credentials.** Use authenticated `PUT /api/v1/auth/me/mpesa-config` to save the operator's Daraja environment, consumer key and secret, shortcode, passkey, and callback base URL. Use sandbox credentials while testing. The callback base URL must be the public HTTPS origin of this API.

7. **Set the external portal URL in Omada.** Configure the guest WLAN's portal/authentication method to use an external portal server and set its redirect URL to:

   ```text
   https://<your-public-api-host>/portal?siteId=<MONGO_SITE_ID>&clientMac=<OMADA_CLIENT_MAC_VALUE>&clientIp=<OMADA_CLIENT_IP_VALUE>&ssidName=<OMADA_SSID_VALUE>
   ```

   Replace the three `OMADA_*_VALUE` placeholders with the controller's supported dynamic URL substitutions for the joining client's MAC address, IP address, and SSID. Keep the query parameter names shown here; the portal also accepts `client_mac`/`mac`, `client_ip`/`ip`, and `ssid` aliases. `siteId` is a fixed MongoDB site ID for this premises. Ensure unauthenticated guest clients are allowed to reach your public API host so the portal and checkout requests can load.

8. **Test before selling access.** Join the guest SSID with a phone, verify it redirects to `/portal` with the correct site and client MAC, choose the bundle, and complete a sandbox STK Push. Confirm the payment and authorization in `/admin`. When testing is successful, configure live Daraja credentials and callbacks before accepting real payments.

### Operator Management Dashboard

Open `/admin` on the deployed API and sign in with the operator account created through `/api/v1/auth/register`. The dashboard shows confirmed gross Wi-Fi sales by period and site, recent purchases, paid sessions awaiting Omada authorization, and unexpired Wi-Fi authorizations. Its **Bundles by location** section creates active bundles for a selected site and lists that site's existing bundles. Management API requests use the logged-in operator's JWT and are scoped to sites owned by that account.

#### First Administrator Login

To create a bootstrap administrator, set `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL`, and `BOOTSTRAP_ADMIN_PASSWORD` in the host's environment settings. Use a new email address and a unique temporary password of at least 16 characters; do not put the password in Git or share it in chat. The server creates the administrator only if that email does not already exist, and never resets the account on restart. On first login at `/admin`, the administrator must set a different password before using protected APIs. After successful setup, remove `BOOTSTRAP_ADMIN_PASSWORD` (and optionally the other bootstrap variables) from the host settings. If the email already belongs to an account, bootstrap does not change that account's role or password.

The device list compares active paid sessions with Omada's authorized-client records. It indicates whether Omada lists the authorization; this is not a live traffic monitor. Use **Disconnect** to disconnect the Omada authorization and unauthorize the client. The session is marked `DISCONNECTED`, while its completed payment remains included in earnings. Omada credentials and a site `omadaSiteId` are required for controller status and disconnect actions.

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/management/dashboard?range=30d` | GET | Earnings and session summary (`7d`, `30d`, `month`, or `all`) |
| `/api/v1/management/devices` | GET | Unexpired paid sessions and matching Omada authorizations |
| `/api/v1/management/devices/{sessionId}/disconnect` | POST | Disconnect and unauthorize a session's client |

### Customer M-Pesa Checkout API

The public portal API returns active plans for a site, starts STK Push using the owning operator's M-Pesa configuration, and creates a paid Wi-Fi session after the M-Pesa callback confirms payment. The amount is read from the saved plan, not from customer input.

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/portal/sites/{siteId}` | GET | Public site details and active plans |
| `/api/v1/portal/sites` | GET | Public list of active sites with active plans |
| `/api/v1/portal/sites/{siteId}/purchase` | POST | Start M-Pesa payment for a plan and client MAC |
| `/api/v1/portal/purchases/{transactionId}?token=...` | GET | Check payment and session status |

Serve the customer portal at `/portal`. For an Omada external portal, configure the redirect URL with the billing site's Mongo ID and the client context supplied by the controller:

```text
https://billing.example.com/portal?siteId=SITE_ID&clientMac=CLIENT_MAC&clientIp=CLIENT_IP&ssidName=NETWORK_NAME
```

The page accepts `siteId` and client values from query parameters. Without `siteId`, it lists public sites that have at least one active bundle so the customer can choose a location.

#### Customer Connection and Disconnection Flow

```mermaid
flowchart TD
  A[Customer selects the Wi-Fi SSID] --> B[Device associates with the Omada access point]
  B --> C[Omada redirects device to the external portal]
  C --> D[Portal loads site and active plans]
  D --> E[Customer chooses a bundle and enters phone number]
  E --> F[Portal sends plan ID and client MAC to the API]
  F --> G[API starts M-Pesa STK Push]
  G --> H{Payment confirmed by Safaricom callback?}
  H -- No --> I[Show failure; customer may retry]
  H -- Yes --> J[API records paid Wi-Fi session]
  J --> K[API asks Omada to authorize the client MAC]
  K --> L{Omada authorization succeeds?}
  L -- No --> M[Session stays pending authorization]
  L -- Yes --> N[Omada applies the bundle duration]
  N --> O[Customer gets Wi-Fi access]
  O --> P[Authorization period expires]
  P --> Q[Omada ends the client's access]
```

The portal polls the purchase-status endpoint while payment and authorization are processing. Access is granted only after Omada authorization succeeds. Omada enforces the purchased time period and ends access at expiry. The API stores the expected `expiresAt` time, but currently has no background job to change the session status to `EXPIRED`; the session record may remain `ACTIVE` after Omada has ended access. If payment succeeds but Omada authorization fails, the session remains `PAID_PENDING_AUTHORIZATION` and the customer will not receive access until the controller issue is resolved.

Checkout request body:

```json
{
  "planId": "PLAN_ID",
  "phoneNumber": "254712345678",
  "clientMac": "AA:BB:CC:DD:EE:FF",
  "clientIp": "192.168.1.20"
}
```

Set `DEFAULT_CALLBACK_URL` to the public HTTPS base URL of this server and set `MPESA_SANDBOX_URL` / `MPESA_PROD_URL` to the Safaricom API environments. Operators configure their merchant settings using authenticated `PUT /api/v1/auth/me/mpesa-config` with `environment`, `consumerKey`, `consumerSecret`, `shortCode`, `passKey`, and optionally `callbackBaseUrl`. Secret fields are not returned by the endpoint. M-Pesa checkout currently supports whole-number KES prices only.

Configure `OMADA_BASE_URL`, `OMADA_CLIENT_ID`, `OMADA_CLIENT_SECRET`, and `OMADA_CONTROLLER_ID` in the API host's environment settings (or `.env` for local development). The integration uses the Omada Software Controller 6.3 Open API. After a successful M-Pesa callback, the service authorizes the client MAC and applies the purchased duration. If authorization or duration setup fails, the session remains `PAID_PENDING_AUTHORIZATION`; failed duration setup also triggers a controller disconnect/unauthorize rollback. See **Set Up an Omada AP and Customer Bundles** above for AP adoption, portal, and site-ID setup.

Each premises needs the Omada EAP adopted by a compatible controller and an upstream gateway/router with internet access. Configure the controller's external portal to `https://billing.example.com/portal` with the query parameters shown above. The customer-facing page is served by this API; Tenda-specific integration is not yet implemented and depends on the exact router model/API or its RADIUS support.

Set `HOST=0.0.0.0`, `MONGO_URI`, and a strong `JWT_SECRET` when deploying the API where multiple remote premises need to reach it. Use HTTPS and restrict database/network access in production. The billing/payment core remains vendor-neutral; additional router families require their own adapter or compatible RADIUS support. The existing payment integration is Safaricom-specific.

## 📚 Webhook Handling

MPESA Connect automatically processes incoming webhooks. Set up your callback URLs using the C2B registration endpoint, and implement handlers for incoming notifications:

```javascript
// TODO: When using as an npm package 
mpesa.on('payment.received', (payment) => {
  console.log('Payment received:', payment);
  // Update your database, notify your user, etc.
});

mpesa.on('payment.failed', (error) => {
  console.error('Payment failed:', error);
  // Handle the failure
});
```

## 🧪 Testing

```bash
# Run tests
npm test

# Run tests with coverage
npm run test:coverage
```

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgements

- [Safaricom Developer Portal](https://developer.safaricom.co.ke/)
- [Hapi.js](https://hapi.dev/) - The framework used
- Contributors who have helped improve this project

---

Built with ❤️ by Kantush