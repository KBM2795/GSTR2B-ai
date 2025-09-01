#!/usr/bin/env node

const { spawn } = require('child_process');
const path = require('path');

console.log('🚀 Starting GSTR2B Azure deployment...');

// Function to run command and return promise
function runCommand(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    console.log(`📦 Running: ${command} ${args.join(' ')}`);
    
    const child = spawn(command, args, {
      stdio: 'inherit',
      shell: true,
      ...options
    });

    child.on('close', (code) => {
      if (code === 0) {
        console.log(`✅ Command completed successfully: ${command}`);
        resolve();
      } else {
        console.error(`❌ Command failed with code ${code}: ${command}`);
        reject(new Error(`Command failed: ${command}`));
      }
    });

    child.on('error', (error) => {
      console.error(`❌ Command error: ${error.message}`);
      reject(error);
    });
  });
}

async function startApp() {
  try {
    // Install Playwright if not already installed
    console.log('🎭 Installing Playwright...');
    try {
      await runCommand('npx', ['playwright', 'install', 'chromium', '--with-deps']);
      console.log('✅ Playwright installed successfully');
    } catch (error) {
      console.log('⚠️ Playwright installation failed, trying alternative method...');
      await runCommand('npm', ['install', 'playwright']);
      await runCommand('npx', ['playwright', 'install', 'chromium']);
    }

    // Start the Next.js server
    console.log('🌐 Starting Next.js server...');
    await runCommand('node', ['.next/standalone/server.js']);
    
  } catch (error) {
    console.error('💥 Startup failed:', error.message);
    process.exit(1);
  }
}

startApp();
