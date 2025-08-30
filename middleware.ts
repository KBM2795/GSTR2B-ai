import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { verifyTokenEdge } from '@/lib/auth'

export function middleware(request: NextRequest) {
  const token = request.cookies.get('auth-token')?.value
  
  
  // Protected routes (including root)
  const protectedPaths = ['/', '/dashboard', '/settings', '/logs', '/setup']
  const isProtectedPath = protectedPaths.some(path => {
    if (path === '/') {
      return request.nextUrl.pathname === '/'
    }
    return request.nextUrl.pathname.startsWith(path)
  })
  
  if (isProtectedPath) {
    if (!token) {
      console.log('❌ No token found in middleware')
      return NextResponse.redirect(new URL('/login', request.url))
    }
    
    console.log('🔍 Middleware token exists, verifying with Edge function...')
    const verify = verifyTokenEdge(token)
    console.log('🔍 Middleware verification result:', verify ? 'SUCCESS' : 'FAILED')
    
    if (!verify) {
      console.log('❌ Token verification failed in middleware')
      return NextResponse.redirect(new URL('/login', request.url))
    }
    
    console.log('✅ Token verified in middleware, allowing access')
  }
  
  // Redirect authenticated users away from login page
  if (request.nextUrl.pathname === '/login' && token && verifyTokenEdge(token)) {
    console.log('✅ Authenticated user accessing login page, redirecting to home')
    return NextResponse.redirect(new URL('/', request.url))
  }
  
  return NextResponse.next()
}

export const config = {
  matcher: ['/', '/dashboard/:path*', '/settings/:path*', '/logs/:path*', '/setup/:path*', '/login'],
}
