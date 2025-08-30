import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import AppConfig from '@/lib/models/AppConfig'
import { verifyToken } from '@/lib/auth'

// POST - Update Excel files list in user's configuration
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
    const { excelFiles } = body

    // Validate input
    if (!Array.isArray(excelFiles)) {
      return NextResponse.json({ 
        error: 'Invalid excel files data. Expected array.'
      }, { status: 400 })
    }

    // Update user's configuration with Excel files list
    const config = await AppConfig.findOneAndUpdate(
      { userId },
      {
        $set: {
          lastUsedExcelFiles: excelFiles.map(file => ({
            name: file.name,
            lastModified: new Date(file.lastModified),
            size: file.size
          })),
          updatedAt: new Date()
        }
      },
      { 
        new: true,
        upsert: false // Don't create if doesn't exist during setup
      }
    )

    // If config doesn't exist yet, just return success - the main config will be created later
    if (!config) {
      return NextResponse.json({ 
        message: 'Excel files list will be saved when configuration is complete',
        excelFiles: excelFiles.map(file => ({
          name: file.name,
          lastModified: new Date(file.lastModified),
          size: file.size
        }))
      }, { status: 200 })
    }

    return NextResponse.json({ 
      message: 'Excel files list updated successfully',
      excelFiles: config.lastUsedExcelFiles
    }, { status: 200 })

  } catch (error) {
    console.error('Error updating Excel files list:', error)
    return NextResponse.json({ 
      error: 'Failed to update Excel files list',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}

// GET - Get Excel files list from user's configuration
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
        error: 'User configuration not found. Please complete setup first.'
      }, { status: 404 })
    }

    return NextResponse.json({ 
      message: 'Excel files list retrieved successfully',
      excelFiles: config.lastUsedExcelFiles || [],
      excelPath: config.excelPath,
      excelFolderName: config.excelFolderName
    }, { status: 200 })

  } catch (error) {
    console.error('Error retrieving Excel files list:', error)
    return NextResponse.json({ 
      error: 'Failed to retrieve Excel files list',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}
