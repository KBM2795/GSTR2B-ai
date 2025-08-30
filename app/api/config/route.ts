import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import AppConfig from '@/lib/models/AppConfig'
import { verifyToken } from '@/lib/auth'

// GET - Retrieve user's app configuration
export async function GET(req: NextRequest) {
  try {
    await dbConnect()
    
    // Get user from token
    const token = req.cookies.get('auth-token')?.value
    if (!token) {
      return NextResponse.json({ error: 'No authentication token' }, { status: 401 })
    }

    const decoded = verifyToken(token)
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid authentication token' }, { status: 401 })
    }
    const userId = decoded.userId

    // Find user's configuration
    const config = await AppConfig.findOne({ userId })
    
    if (!config) {
      return NextResponse.json({ 
        message: 'No configuration found',
        config: null 
      }, { status: 200 })
    }

    return NextResponse.json({ 
      message: 'Configuration retrieved successfully',
      config: {
        id: config._id,
        excelPath: config.excelPath,
        storagePath: config.storagePath,
        webhookUrl: config.webhookUrl,
        excelFolderName: config.excelFolderName,
        storageFolderName: config.storageFolderName,
        lastUsedExcelFiles: config.lastUsedExcelFiles,
        createdAt: config.createdAt,
        updatedAt: config.updatedAt
      }
    }, { status: 200 })

  } catch (error) {
    console.error('Error retrieving app configuration:', error)
    return NextResponse.json({ 
      error: 'Failed to retrieve configuration',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}

// POST - Create or update user's app configuration
export async function POST(req: NextRequest) {
  try {
    await dbConnect()
    
    // Get user from token
    const token = req.cookies.get('auth-token')?.value
    if (!token) {
      return NextResponse.json({ error: 'No authentication token' }, { status: 401 })
    }

    const decoded = verifyToken(token)
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid authentication token' }, { status: 401 })
    }
    const userId = decoded.userId

    const body = await req.json()
    const { 
      excelPath, 
      storagePath, 
      webhookUrl, 
      excelFolderName, 
      storageFolderName,
      lastUsedExcelFiles 
    } = body

    // Validate required fields
    if (!excelPath || !storagePath || !webhookUrl) {
      return NextResponse.json({ 
        error: 'Missing required fields',
        required: ['excelPath', 'storagePath', 'webhookUrl']
      }, { status: 400 })
    }

    // Create or update configuration
    const config = await AppConfig.findOneAndUpdate(
      { userId },
      {
        userId,
        excelPath,
        storagePath,
        webhookUrl,
        excelFolderName: excelFolderName || excelPath,
        storageFolderName: storageFolderName || storagePath,
        lastUsedExcelFiles: lastUsedExcelFiles || [],
        updatedAt: new Date()
      },
      { 
        upsert: true, 
        new: true,
        runValidators: true
      }
    )

    return NextResponse.json({ 
      message: 'Configuration saved successfully',
      config: {
        id: config._id,
        excelPath: config.excelPath,
        storagePath: config.storagePath,
        webhookUrl: config.webhookUrl,
        excelFolderName: config.excelFolderName,
        storageFolderName: config.storageFolderName,
        lastUsedExcelFiles: config.lastUsedExcelFiles,
        createdAt: config.createdAt,
        updatedAt: config.updatedAt
      }
    }, { status: 200 })

  } catch (error) {
    console.error('Error saving app configuration:', error)
    return NextResponse.json({ 
      error: 'Failed to save configuration',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}

// DELETE - Delete user's app configuration
export async function DELETE(req: NextRequest) {
  try {
    await dbConnect()
    
    // Get user from token
    const token = req.cookies.get('auth-token')?.value
    if (!token) {
      return NextResponse.json({ error: 'No authentication token' }, { status: 401 })
    }

    const decoded = verifyToken(token)
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid authentication token' }, { status: 401 })
    }
    const userId = decoded.userId

    // Delete user's configuration
    const result = await AppConfig.findOneAndDelete({ userId })
    
    if (!result) {
      return NextResponse.json({ 
        error: 'Configuration not found' 
      }, { status: 404 })
    }

    return NextResponse.json({ 
      message: 'Configuration deleted successfully'
    }, { status: 200 })

  } catch (error) {
    console.error('Error deleting app configuration:', error)
    return NextResponse.json({ 
      error: 'Failed to delete configuration',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}
