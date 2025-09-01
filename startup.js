#!/usr/bin/env node

const { spawn } = require('child_process');
const path = require('path');

console.log('🚀 Starting GSTR2B Azure deployment...');

// Function to run command with timeout
function runCommand(command, args, options = {}, timeoutMs = 600000) { // 10 min timeout
  return new Promise((resolve, reject) => {
    console.log(`📦 Running: ${command} ${args.join(' ')}`);
    
    const child = spawn(command, args, {
      stdio: 'inherit',
      shell: true,
      ...options
    });

    // Only set timeout if timeoutMs > 0 (for server commands, use 0 = no timeout)
    let timeout;
    if (timeoutMs > 0) {
      timeout = setTimeout(() => {
        console.log(`⏰ Command timeout after ${timeoutMs/1000}s, killing process...`);
        child.kill('SIGTERM');
        reject(new Error(`Command timeout: ${command}`));
      }, timeoutMs);
    } else {
      console.log(`🔄 Running ${command} indefinitely (no timeout)...`);
    }

    child.on('close', (code) => {
      if (timeout) clearTimeout(timeout);
      if (code === 0) {
        console.log(`✅ Command completed successfully: ${command}`);
        resolve();
      } else {
        console.error(`❌ Command failed with code ${code}: ${command}`);
        reject(new Error(`Command failed: ${command}`));
      }
    });

    child.on('error', (error) => {
      if (timeout) clearTimeout(timeout);
      console.error(`❌ Command error: ${error.message}`);
      reject(error);
    });
  });
}

async function startApp() {
  try {
    console.log('� Step 1: Installing Playwright package...');
    await runCommand('npm', ['install', 'playwright'], {}, 300000); // 5 min timeout
    console.log('✅ Playwright package installed');

    console.log('🎭 Step 2: Installing Playwright browsers using npx...');
    await runCommand('npx', ['playwright', 'install', 'chromium', '--with-deps'], {}, 600000); // 10 min timeout
    console.log('✅ Playwright browsers installed');

    // Step 2.5: Build the Next.js app if .next directory doesn't exist
    const fs = require('fs');
    if (!fs.existsSync('.next')) {
      console.log('🔨 Step 2.5: Building Next.js app...');
      await runCommand('npm', ['run', 'build'], {}, 600000); // 10 min timeout
      console.log('✅ Next.js build completed');
    } else {
      console.log('✅ Next.js build already exists');
    }

    // Start the Next.js server
    console.log('🌐 Step 3: Starting Next.js server...');
    console.log(`📍 Server will be available at: https://gstr2b-autonerve.azurewebsites.net`);
    
    // Check if standalone server exists, if not use npm start
    const standaloneServerPath = '.next/standalone/server.js';
    
    if (fs.existsSync(standaloneServerPath)) {
      console.log('📦 Using standalone server...');
      await runCommand('node', ['.next/standalone/server.js'], {}, 0);
    } else {
      console.log('📦 Standalone server not found, using npm start...');
      await runCommand('npm', ['start'], {}, 0);
    }
    
  } catch (error) {
    console.error('💥 Startup failed:', error.message);
    console.log('🔄 Attempting fallback startup without Playwright...');
    
    try {
      // Fallback: Try npm start instead of standalone
      console.log('🌐 Starting Next.js server (fallback mode)...');
      await runCommand('npm', ['start'], {}, 0);
    } catch (fallbackError) {
      console.error('💥 Fallback startup also failed:', fallbackError.message);
      console.log('🔄 Retrying in 30 seconds...');
      
      setTimeout(() => {
        console.log('🔁 Retrying startup...');
        startApp();
      }, 30000);
    }
  }
}

startApp();
