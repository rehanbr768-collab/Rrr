# Rehan Demo Pay — Two-Phone Setup, Security Rules & Deployment Guide

> **SIMULATION NOTICE**: Rehan Demo Pay is an interactive **DEMO simulation only**. It never connects to real UPI, NPCI, or banking networks and never transfers real money.

---

## 1. How Two Separate Phones Connect Over the Internet

1. Open the app URL on **Phone 1** and **Phone 2** (Chrome on Android, or tap **Install App** to add **Rehan Demo Pay** to the home screen).
2. **Sign in with different Google accounts** on each phone:
   - **Phone 1 (Customer)**: Sign in with Google Account A, select **Customer**, and register a unique Demo ID (for example `cust_ali01`).
   - **Phone 2 (Shopkeeper)**: Sign in with Google Account B, select **Shopkeeper**, and register a unique Demo ID (for example `shop_rehan01`).
3. On **Phone 2 (Shopkeeper)**:
   - Open the **Shopkeeper** dashboard to view your **Demo Shop QR Code**.
   - Keep **Soundbox ON** (choose **English** or **Hindi**).
4. On **Phone 1 (Customer)**:
   - Tap **Scan Demo QR** (or type `shop_rehan01`), enter a demo amount (e.g., `500`), and tap **Pay Demo**.
   - Phone 1 immediately shows a **DEMO Payment Success** screen (with `DEMO` watermark) and logs **`DEMO SENT`**.
   - Phone 2 receives the demo transfer in real time via Firebase `onSnapshot`, shows a large **`DEMO PAYMENT RECEIVED`** alert, logs **`DEMO RECEIVED`**, and announces via Text-to-Speech:
     - English: *"Demo payment received, 500 rupees."*
     - Hindi: *"Demo payment prapt hua, 500 rupaye."*

---

## 2. Firebase Configuration & Security Rules

This project uses the provisioned Firebase project in `firebase-applet-config.json` with **Google Authentication** and **Firestore Real-Time Listeners (`onSnapshot`)**.

### Live Firestore Rules (`firestore.rules`)
- `/demoDirectory/{demoId}`: `get` only for signed-in users (`list` disabled); only the owner UID can create/update/delete their own Demo ID.
- `/demoUsers/{userId}`: Strict owner-only access (`request.auth.uid == userId`), enforcing `demoBalance >= 0` and valid Demo ID format (`^[a-z0-9_\-]{3,32}$`).
- `/demoUsers/{userId}/demoLoans/{loanId}`: Owner-only Demo Loan ledger for taking and repaying simulated Demo Loans from the user's Demo Account balance.
- `/demoTransfers/{txId}`:
  - `get`/`list`: Restricted strictly to `customerUid == request.auth.uid || shopkeeperUid == request.auth.uid`.
  - `create`: Verified Google user only; `isDemo == true`; `amount > 0 && amount <= 1000000`; `customerUid != shopkeeperUid`; recipient Demo ID must exist in `/demoDirectory`.
  - `update`: Only the recipient (`shopkeeperUid == request.auth.uid`) can transition `status` from `'sent'` to `'received'`.
  - `delete`: Disabled (`false`).

### Reference: Equivalent Firebase Realtime Database (`database.rules.json`)
If you ever deploy against a standalone Firebase Realtime Database instance instead of Firestore, use these matching security rules:

```json
{
  "rules": {
    "demoDirectory": {
      "$demoId": {
        ".read": "auth != null",
        ".write": "auth != null && (!data.exists() || data.child('ownerUid').val() === auth.uid) && newData.child('ownerUid').val() === auth.uid"
      }
    },
    "demoUsers": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        ".write": "auth != null && auth.uid === $uid"
      }
    },
    "demoTransfers": {
      ".read": "auth != null && (query.orderByChild === 'shopkeeperUid' || query.orderByChild === 'customerUid') && query.equalTo === auth.uid",
      "$txId": {
        ".read": "auth != null && (data.child('customerUid').val() === auth.uid || data.child('shopkeeperUid').val() === auth.uid)",
        ".write": "auth != null && ((!data.exists() && newData.child('customerUid').val() === auth.uid && newData.child('isDemo').val() === true && newData.child('amount').isNumber() && newData.child('amount').val() > 0) || (data.exists() && data.child('shopkeeperUid').val() === auth.uid && newData.child('status').val() === 'received'))"
      }
    }
  }
}
```

---

## 3. Build & Deployment Instructions

```bash
# 1. Install dependencies
npm install

# 2. Type-check and build production bundle
npm run lint
npm run build

# 3. Run Express + Vite production server on port 3000
NODE_ENV=production npm start
```
