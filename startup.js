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

    // Set timeout
    const timeout = setTimeout(() => {
      console.log(`⏰ Command timeout after ${timeoutMs/1000}s, killing process...`);
      child.kill('SIGTERM');
      reject(new Error(`Command timeout: ${command}`));
    }, timeoutMs);

    child.on('close', (code) => {
      clearTimeout(timeout);
      if (code === 0) {
        console.log(`✅ Command completed successfully: ${command}`);
        resolve();
      } else {
        console.error(`❌ Command failed with code ${code}: ${command}`);
        reject(new Error(`Command failed: ${command}`));
      }
    });

    child.on('error', (error) => {
      clearTimeout(timeout);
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

    // Start the Next.js server
    console.log('🌐 Step 3: Starting Next.js server...');
    console.log(`📍 Server will be available at: https://gstr2b-autonerve.azurewebsites.net`);
    
    // Start server without timeout (should run indefinitely)
    await runCommand('node', ['.next/standalone/server.js'], {}, 0);
    
  } catch (error) {
    console.error('💥 Startup failed:', error.message);
    console.log('🔄 Attempting fallback startup without Playwright...');
    
    try {
      // Fallback: Start server without Playwright if installation fails
      console.log('🌐 Starting Next.js server (fallback mode)...');
      await runCommand('node', ['.next/standalone/server.js'], {}, 0);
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
