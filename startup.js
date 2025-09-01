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
    console.log('🔍 Checking if dependencies are already installed...');
    
    // Check if Playwright is already available
    try {
      await runCommand('npx', ['playwright', '--version'], {}, 30000); // 30s timeout for version check
      console.log('✅ Playwright already available, skipping installation');
    } catch (error) {
      console.log('🎭 Installing Playwright (this may take 5-10 minutes on first run)...');
      
      try {
        // Try lightweight installation first
        await runCommand('npx', ['playwright', 'install', 'chromium'], {}, 600000); // 10 min timeout
        console.log('✅ Playwright installed successfully');
      } catch (error) {
        console.log('⚠️ Playwright installation failed, trying with system dependencies...');
        await runCommand('npx', ['playwright', 'install-deps', 'chromium'], {}, 300000); // 5 min timeout
        await runCommand('npx', ['playwright', 'install', 'chromium'], {}, 300000); // 5 min timeout
      }
    }

    // Start the Next.js server
    console.log('🌐 Starting Next.js server...');
    console.log(`📍 Server will be available at: https://gstr2b-autonerve.azurewebsites.net`);
    
    // Start server without timeout (should run indefinitely)
    await runCommand('node', ['.next/standalone/server.js'], {}, 0);
    
  } catch (error) {
    console.error('💥 Startup failed:', error.message);
    console.log('🔄 Retrying in 30 seconds...');
    
    setTimeout(() => {
      console.log('🔁 Retrying startup...');
      startApp();
    }, 30000);
  }
}

startApp();
