// Build-time environment check
if (!process.env.MONGODB_URI && process.env.NODE_ENV === 'production') {
  console.warn('⚠️  MONGODB_URI not set - some features may not work')
}

export const config = {
  mongodb: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/gstr2b-dev'
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'dev-secret-key'
  },
  auth: {
    secret: process.env.NEXTAUTH_SECRET || 'dev-nextauth-secret'
  },
  captcha: {
    userId: process.env.TRUECAPTCHA_USERID || '',
    apiKey: process.env.TRUECAPTCHA_APIKEY || ''
  }
}

export default config
