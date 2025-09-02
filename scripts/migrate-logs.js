const { execSync } = require('child_process');
const path = require('path');

// Load environment variables from .env.local
require('dotenv').config({ path: path.join(process.cwd(), '.env.local') });

console.log('🚀 Starting logs migration to MongoDB...');
console.log('⚠️  Make sure MONGODB_URI is set in your .env.local file');

// Check if MONGODB_URI is loaded
if (process.env.MONGODB_URI) {
  console.log('✅ MONGODB_URI found in environment');
} else {
  console.error('❌ MONGODB_URI not found in environment variables');
  console.log('Current working directory:', process.cwd());
  console.log('Looking for .env.local at:', path.join(process.cwd(), '.env.local'));
  process.exit(1);
}

try {
  // Run the TypeScript migration script with environment variables
  execSync('npx tsx scripts/migrate-logs.ts', {
    stdio: 'inherit',
    cwd: process.cwd(),
    env: { ...process.env } // Pass all environment variables
  });
  
  console.log('✅ Migration completed successfully!');
} catch (error) {
  console.error('❌ Migration failed:', error.message);
  process.exit(1);
}
