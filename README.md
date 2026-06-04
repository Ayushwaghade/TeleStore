# 📦 TeleStore Drive

TeleStore is a cost-optimized, secure, and private cloud storage platform that utilizes the **Telegram MTProto API** as an unlimited backend storage engine. It provides a premium, user-friendly interface inspired by Google Drive, with built-in client chunking, on-the-fly encryption, multi-file uploads, custom image interaction HUDs, and secure stateless file sharing.

---

## ✨ Key Features

### 🖥️ Google Drive Redesigned UI
- **Drive Aesthetics:** Light-themed workspace with standard navigation sidebar, breadcrumb trackers, elevated file cards, and smooth hover micro-animations.
- **Dynamic Toolbar:** Layout switching (List vs. Grid view) and float triggers for bulk item selections.
- **Logical Quota Tracking:** Dynamic indicators to trace logical files vs. actual physical bytes saved via deduplication.

### 🔒 Cryptographic Encryption & Chunking
- **AES-256-GCM Encryption:** Chunks are encrypted in transit/memory using random Initialization Vectors (IV) before syndication to Telegram, ensuring zero-knowledge privacy.
- **Large File Support:** Auto-chunks heavy files, transfers blocks sequentially to bypass rate limits, and re-stitches/decrypts them on the fly during download streams.
- **Intellectual Deduplication:** Automatically calculates SHA-256 checksums in the browser. If a file duplicate is detected under the user's account, it creates a database reference instead of uploading identical bytes again, saving massive network bandwidth.

### 🖼️ Cinematic Gallery & Zoom HUD
- **Dark-Theme Gallery Backdrop:** A sleek modal viewport for reviewing images, streaming videos, and reading PDF or text document previews.
- **Zoom & Pan Controls:** Floating HUD overlay for zooming (100% to 400%), double-click scaling, and lag-free mouse drag panning.

### 📤 Multi-File Queue
- Sequential queue processing that uploads files one-by-one to prevent Telegram MTProto connection pressure or rate limit blocks.
- Real-time slide-up progress HUD containing speeds, queue indexes, and percentage metrics.

### 🔗 Stateless Public Sharing
- **JWT Link Signing:** Share files by generating signed tokens containing owner scope context and expiry options (`1h`, `24h`, `7d`, `30d`, `never`).
- **No-Auth Streaming:** Recipients can view file metadata (`/share/:token/info`) and download the file directly via an anonymous streaming interface without having an account.
- **Instant Revocation:** Utilizes a stateless revocation blocklist stored directly on the file document to invalidate links instantly.

---

## 🛠️ Tech Stack

- **Frontend:**
  - React (TypeScript) + Vite
  - Tailwind CSS / Vanilla CSS Variables
  - Motion (Framer Motion)
  - Lucide Icons
  - Axios
- **Backend:**
  - Node.js + Express
  - MongoDB (Mongoose)
  - GramJS (Telegram MTProto Client library)
  - JSON Web Tokens (JWT)

---

## 📁 Repository Structure

```text
TeleStore/
├── frontend/                  # React Vite Client
│   ├── src/
│   │   ├── components/        # Modular UI elements (Sidebar, ShareModal, Topbar, etc.)
│   │   ├── services/          # API services wrapper (axios endpoints configuration)
│   │   ├── types/             # TypeScript interfaces
│   │   ├── App.tsx            # Application entrypoint & Share route interceptor
│   │   └── index.css          # Design tokens and custom CSS
│   └── package.json
└── telestore-backend/         # Express Node App
    ├── src/
    │   ├── middleware/        # Authentication & parsing middlewares
    │   ├── models/            # Mongoose schemas (User, File, Folder)
    │   ├── routes/            # Route controllers (Auth, Files, Folders, Share)
    │   ├── services/          # Services layer (Encryption, Telegram GramJS setup)
    │   └── app.js             # Express startup file
    ├── verify-backend.js      # Backend integration self-testing suite
    └── package.json
```

---

## ⚙️ Configuration & Setup

### Prerequisites
- Node.js (v18+)
- MongoDB (Running locally or MongoDB Atlas)
- Telegram **API ID** and **API Hash** (Get yours from [my.telegram.org](https://my.telegram.org))
- A dedicated Telegram **Channel ID** (Create a private channel, add your bot/account, and copy the channel's entity ID)

### 1. Backend Setup
1. Navigate to the backend directory:
   ```bash
   cd telestore-backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create a `.env` file in the root of `telestore-backend/`:
   ```env
   PORT=3000
   MONGODB_URI=mongodb://localhost:27017/telestore
   JWT_SECRET=your_jwt_access_secret_hex_string
   JWT_EXPIRY=15m
   JWT_REFRESH_SECRET=your_jwt_refresh_secret_hex_string
   JWT_REFRESH_EXPIRY=7d
   TELEGRAM_API_ID=your_telegram_api_id
   TELEGRAM_API_HASH=your_telegram_api_hash
   TELEGRAM_SESSION=your_logged_in_gramjs_string_session
   ENCRYPTION_KEY=32_byte_hex_string_for_aes_256_gcm
   ENCRYPTION_ENABLED=true
   SHARE_TOKEN_SECRET=separate_token_signing_secret_hex_string
   FRONTEND_URL=http://localhost:5173
   ```
4. Run backend integration tests to verify database and Telegram connectivity:
   ```bash
   node verify-backend.js
   ```
5. Start backend in development mode:
   ```bash
   npm run dev
   ```

### 2. Frontend Setup
1. Navigate to the frontend directory:
   ```bash
   cd ../frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the Vite development server:
   ```bash
   npm run dev
   ```
4. Access the web app at `http://localhost:5173`.

---

## 🛡️ Security Overview

| Threat Vector | Countermeasure |
|---|---|
| **Eavesdropping on Telegram** | AES-256-GCM chunk encryption prior to upload. Only the TeleStore owner has decryption keys. |
| **Token Tampering (Sharing)** | JWT signature validation using a dedicated `SHARE_TOKEN_SECRET`. |
| **Leaked/Forwarded Share Links** | Configurable expirations (`1h`, `24h`, etc.) and instant link revocation blocklists. |
| **Unauthorized File Download** | File queries check owner id parameters before returning metadata or file streams. |
| **Brute-Force Link Guessing** | High-entropy 256-bit signature verification. |

---

## 🔮 Future Roadmap
- 🔑 **Password-Protected Shares:** Allow users to seal public links with password keys.
- ⏳ **Download Limits:** Expire public links automatically after a designated number of downloads.
- 📊 **Share Analytics:** Log downloads count, request locations, and traffic charts.
- 📁 **Zip Folder Downloads:** Archive whole directories on-the-fly for bulk downloads.
