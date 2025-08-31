import { useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { isGlobalProcessRunning } from '@/components/dashboard-layout'

export function useNavigationGuard() {
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    // Store original push method
    const originalPush = router.push
    const originalReplace = router.replace

    // Override router methods to add confirmation
    router.push = function(href: string, options?: any) {
      if (isGlobalProcessRunning()) {
        const confirmLeave = window.confirm(
          '⚠️ GSTR-2B Process Running\n\nA GSTR-2B automation process is currently running. If you navigate away:\n\n• The process will continue in the background\n• You can return to monitor progress\n• Files will be saved when completed\n\nAre you sure you want to continue?'
        )
        if (!confirmLeave) {
          return Promise.resolve(true)
        }
      }
      return originalPush.call(this, href, options)
    }

    router.replace = function(href: string, options?: any) {
      if (isGlobalProcessRunning()) {
        const confirmLeave = window.confirm(
          '⚠️ GSTR-2B Process Running\n\nA GSTR-2B automation process is currently running. If you navigate away:\n\n• The process will continue in the background\n• You can return to monitor progress\n• Files will be saved when completed\n\nAre you sure you want to continue?'
        )
        if (!confirmLeave) {
          return Promise.resolve(true)
        }
      }
      return originalReplace.call(this, href, options)
    }

    // Cleanup function to restore original methods
    return () => {
      router.push = originalPush
      router.replace = originalReplace
    }
  }, [router, pathname])
}
