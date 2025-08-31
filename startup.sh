#!/bin/bash
echo "Installing dependencies..."
npm install
echo "Building Next.js application..."
npm run build
echo "Installing Playwright browsers..."
npx playwright install --with-deps chromium
echo "Starting Next.js application..."
npm start