# GSTR2B Automation System

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-15.2.4-black?style=for-the-badge&logo=next.js" alt="Next.js" />
  <img src="https://img.shields.io/badge/TypeScript-5.0-blue?style=for-the-badge&logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/MongoDB-6.0-green?style=for-the-badge&logo=mongodb" alt="MongoDB" />
  <img src="https://img.shields.io/badge/Playwright-1.51-purple?style=for-the-badge&logo=playwright" alt="Playwright" />
</p>

A powerful, enterprise-grade automation solution for downloading and managing **GSTR-2B** (Goods and Services Tax Return 2B) documents from the GST Portal. Built with Next.js, Playwright, and MongoDB for seamless automation and data management.

---

## ✨ Features

### 🤖 Automated GSTR-2B Download
- **Headless Browser Automation**: Uses Playwright for reliable GST portal navigation
- **Multi-CAPTCHA Solving**: Integrated with AntiCaptcha, TrueCaptcha, and OCR.space APIs
- **Smart Login Handling**: Automatic login with captcha solving and retry mechanisms
- **Quarterly & Monthly Downloads**: Supports all financial year periods

### 📁 Excel File Management
- **File System Access API**: Direct browser-based folder access for Excel files
- **Excel Processing**: Read, process, and export Excel files (.xlsx, .xls, .csv)
- **File Preview**: View file contents before processing
- **Batch Processing**: Handle multiple files efficiently

### 🗄️ Database Integration
- **MongoDB Storage**: Persistent configuration and logging
- **User-specific Data**: Multi-user support with isolated configurations
- **Activity Logging**: Comprehensive logging of all operations
- **Webhook Logs**: Track external integrations

### 🔐 Security & Authentication
- **JWT Authentication**: Secure user sessions
- **Password Hashing**: bcrypt-based password security
- **Protected Routes**: Middleware-based route protection

### 📊 Dashboard & Monitoring
- **Real-time Status**: Live process monitoring with streaming updates
- **Activity Logs**: Detailed logs for debugging and auditing
- **Webhook Integration**: Connect with external workflows (email notifications, etc.)

---

## 🛠️ Tech Stack

| Category | Technology |
|----------|------------|
| **Frontend** | Next.js 15, React 19, TypeScript |
| **Styling** | Tailwind CSS 4, Radix UI, Lucide Icons |
| **Backend** | Next.js API Routes, MongoDB, Mongoose |
| **Automation** | Playwright, AntiCaptcha |
| **Excel Processing** | XLSX.js, File System Access API |
| **Authentication** | JWT, bcryptjs |
| **Charts** | Recharts |

---

## 📋 Prerequisites

- **Node.js** 18.x or higher
- **MongoDB** instance (local or cloud - MongoDB Atlas)
- **Chromium Browser** (auto-installed by Playwright)
- **API Keys** (optional):
  - AntiCaptcha API key for CAPTCHA solving
  - TrueCaptcha or OCR.space for fallback CAPTCHA

---

## 🚀 Installation

### 1. Clone the Repository
```bash
git clone <repository-url>
cd gstr2b-app
```

### 2. Install Dependencies
```bash
npm install --legacy-peer-deps
```

### 3. Configure Environment Variables
Create a `.env.local` file in the root directory:

```env
# MongoDB Connection
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/<database>

# Authentication
JWT_SECRET=your-super-secret-jwt-key

# CAPTCHA Solving (Optional)
ANTICAPTCHA_API_KEY=your-anticaptcha-api-key
TRUECAPTCHA_USERID=your-truecaptcha-userid
TRUECAPTCHA_APIKEY=your-truecaptcha-apikey
OCRSPACE_API_KEY=your-ocrspace-api-key
```

### 4. Install Playwright Browsers
```bash
npx playwright install chromium
```

### 5. Start the Development Server
```bash
npm run dev
```

The application will be available at `http://localhost:3000`

---

## 📦 Production Deployment

### Build for Production
```bash
npm run build
npm start
```

### Azure Deployment
```bash
npm run start:azure
```

### Vercel Deployment
```bash
npm run start:production
```

---

## 🔧 Configuration

### Initial Setup Wizard
1. Navigate to `/setup` after first login
2. **Select Excel Folder**: Choose the source folder for Excel files
3. **Select Storage Folder**: Choose where downloaded files will be saved
4. **Configure Webhook URL**: Set up email/notification webhook
5. Complete the setup to access the dashboard

### Folder Structure
```
GSTR2B-ClientData/
└── Client_Name/
    └── 2024-25/           # Financial Year
        └── Q1/            # Quarter
            ├── Apr/       # Monthly folders
            ├── May/
            └── Jun/
```

---

## 📡 API Endpoints

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | User login |
| POST | `/api/auth/logout` | User logout |
| GET | `/api/auth/verify` | Verify JWT token |

### GSTR-2B Processing
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/process-gstr2b` | Start GSTR-2B download process |
| GET | `/api/process-gstr2b/status` | Get current process status |
| POST | `/api/process-gstr2b/stop` | Stop running process |
| POST | `/api/process-gstr2b/logs` | Get process logs (SSE stream) |

### Configuration
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/config` | Get user configuration |
| POST | `/api/config` | Save/update configuration |
| DELETE | `/api/config` | Delete configuration |

### Logs
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/activity-logs` | Get activity logs |
| GET | `/api/webhook-logs` | Get webhook logs |

---

## 🖥️ Browser Compatibility

| Browser | Support | Notes |
|---------|---------|-------|
| Chrome 86+ | ✅ Full | Recommended |
| Edge 86+ | ✅ Full | |
| Opera 72+ | ✅ Full | |
| Firefox | ❌ Limited | No File System Access API |
| Safari | ❌ Limited | No File System Access API |

---

## 📐 Project Structure

```
gstr2b-app/
├── app/
│   ├── api/                    # API routes
│   │   ├── auth/               # Authentication endpoints
│   │   ├── config/             # Configuration endpoints
│   │   ├── process-gstr2b/     # GSTR-2B automation endpoints
│   │   └── webhook-logs/       # Webhook logging
│   ├── dashboard/              # Dashboard page
│   ├── login/                  # Login page
│   ├── logs/                   # Logs viewer page
│   ├── settings/               # Settings page
│   └── setup/                  # Setup wizard page
├── components/
│   ├── ui/                     # Radix UI components
│   ├── dashboard-content.tsx   # Main dashboard UI
│   ├── excel-manager.tsx       # Excel file management
│   ├── setup-wizard.tsx        # Initial configuration wizard
│   └── settings-content.tsx    # Settings UI
├── lib/
│   ├── models/                 # Mongoose models
│   ├── gstr2b-automation.ts    # Playwright automation logic
│   ├── excel-manager.ts        # Excel processing utilities
│   ├── file-storage.ts         # File storage helpers
│   └── mongodb.ts              # Database connection
├── public/                     # Static assets
├── scripts/                    # Utility scripts
└── types/                      # TypeScript definitions
```

---

## 🔒 Security Considerations

1. **User Consent**: File System Access API requires explicit user permission
2. **Sandboxed Access**: Only user-selected directories are accessible
3. **Client-Side Processing**: Files are processed locally, not uploaded to server
4. **Database Security**: User configurations stored with authentication
5. **Environment Variables**: Sensitive data stored in environment variables

---

## 🔄 Database Migration

If migrating from file-based storage to MongoDB, refer to the migration guides:
- [API Migration Guide](./API_MIGRATION_COMPLETE.md)
- [Database Migration Guide](./DATABASE_MIGRATION_GUIDE.md)
- [Logs Migration Guide](./LOGS_MIGRATION_GUIDE.md)

---

## 🐛 Troubleshooting

### Common Issues

**CAPTCHA Solving Failures**
- Ensure CAPTCHA API keys are correctly configured
- Check API rate limits and balance
- The system will retry with alternative solvers

**Browser Automation Errors**
- Run `npx playwright install chromium` to install browser
- Ensure sufficient system resources for headless browser

**Database Connection Issues**
- Verify `MONGODB_URI` is correctly set
- Check MongoDB network access permissions
- Ensure IP is whitelisted in MongoDB Atlas

**File System Access Errors**
- Use a compatible browser (Chrome, Edge, or Opera)
- Grant folder access permissions when prompted

---

## 📝 Scripts

```bash
npm run dev          # Start development server
npm run build        # Build for production
npm run start        # Start production server
npm run lint         # Run ESLint
npm run seed         # Run database seeding
npm run migrate-logs # Migrate logs to database
```

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## 📄 License

This project is private and proprietary.

---

## 📧 Support

For support and queries, please contact the development team.

---

<p align="center">
  <strong>Built with ❤️ for seamless GST automation</strong>
</p>
