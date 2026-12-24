# JTS GrowthOS Enterprise v3.0 — AI Lead Discovery & Omnichannel Hub (India & UAE)

Clean MVC full-stack marketing automation & lead-generation platform built for **JTS** (`E:\JTS-Marketing-Hub`) powered by **MongoDB Atlas (`jts_marketing_hub`)**.

## Default Role-Based Login Accounts
- **Super Admin:** `admin@jts.com` / `Admin@123` (Full Access, API Keys, Team Management, Delete/Purge)
- **Growth Manager:** `manager@jts.com` / `Manager@123` (Lead Scraper, Sheet, Campaigns, Drip & Scheduler)
- **Telecaller Desk:** `caller@jts.com` / `Caller@123` (Lead Sheet Entry & Excel Sync Only — No Delete/Blast)

## Folder Architecture
```text
E:\JTS-Marketing-Hub\
├── start-jts-marketing.bat
├── backend\
│   ├── .env
│   ├── scripts\migrateSqliteToMongo.js
│   └── src\
│       ├── server.js & app.js
│       ├── config\database.js
│       ├── models\ (Counter, User, Lead, ScrapeJob, Campaign, CampaignLog, ChannelConfig)
│       ├── middleware\authMiddleware.js
│       ├── controllers\ (auth, lead, campaign, channelAndWebhook)
│       ├── routes\ (authRoutes, leadRoutes, campaignRoutes, platformRoutes)
│       ├── services\ (auth, leadScraper, excel, aiContent, whatsappQr, campaignQueue, metaWebhook, schedulerAndDrip)
│       └── utils\phoneAndFlags.js
└── frontend\
    └── src\
        ├── services\api.js
        ├── context\AuthContext.jsx
        ├── components\ (auth\LoginPage.jsx, layout\Sidebar.jsx)
        └── pages\ (Overview, LeadExtractor, LeadSheet, CampaignStudio, ChannelsAndWebhooks, TeamUsers)
```
