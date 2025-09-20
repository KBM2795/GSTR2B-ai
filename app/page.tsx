"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/components/auth-provider"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { motion, useTransform, useScroll } from "framer-motion"
import Image from "next/image"

// Animated Line Path Component
const DemoSkiper19 = () => {
  const { scrollYProgress } = useScroll()

  return (
    <div className="fixed inset-0 w-full h-full pointer-events-none overflow-hidden opacity-30 dark:opacity-20">
      <LinePath
        className="absolute inset-0 w-full h-full"
        scrollYProgress={scrollYProgress}
      />
    </div>
  )
}

const LinePath = ({
  className,
  scrollYProgress,
}: {
  className: string
  scrollYProgress: any
}) => {
  const pathLength = useTransform(scrollYProgress, [0, 1], [0, 1])

  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 1278 2319"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <motion.path
        d="M876.605 394.131C788.982 335.917 696.198 358.139 691.836 416.303C685.453 501.424 853.722 498.43 941.95 409.714C1016.1 335.156 1008.64 186.907 906.167 142.846C807.014 100.212 712.699 198.494 789.049 245.127C889.053 306.207 986.062 116.979 840.548 43.3233C743.932 -5.58141 678.027 57.1682 672.279 112.188C666.53 167.208 712.538 172.943 736.353 163.088C760.167 153.234 764.14 120.924 746.651 93.3868C717.461 47.4252 638.894 77.8642 601.018 116.979C568.164 150.908 557 201.079 576.467 246.924C593.342 286.664 630.24 310.55 671.68 302.614C756.114 286.446 729.747 206.546 681.86 186.442C630.54 164.898 492 209.318 495.026 287.644C496.837 334.494 518.402 366.466 582.455 367.287C680.013 368.538 771.538 299.456 898.634 292.434C1007.02 286.446 1192.67 309.384 1242.36 382.258C1266.99 418.39 1273.65 443.108 1247.75 474.477C1217.32 511.33 1149.4 511.259 1096.84 466.093C1044.29 420.928 1029.14 380.576 1033.97 324.172C1038.31 273.428 1069.55 228.986 1117.2 216.384C1152.2 207.128 1188.29 213.629 1194.45 245.127C1201.49 281.062 1132.22 280.104 1100.44 272.673C1065.32 264.464 1044.22 234.837 1032.77 201.413C1019.29 162.061 1029.71 131.126 1056.44 100.965C1086.19 67.4032 1143.96 54.5526 1175.78 86.1513C1207.02 117.17 1186.81 143.379 1156.22 166.691C1112.57 199.959 1052.57 186.238 999.784 155.164C957.312 130.164 899.171 63.7054 931.284 26.3214C952.068 2.12513 996.288 3.87363 1007.22 43.58C1018.15 83.2749 1003.56 122.644 975.969 163.376C948.377 204.107 907.272 255.122 913.558 321.045C919.727 385.734 990.968 497.068 1063.84 503.35C1111.46 507.456 1166.79 511.984 1175.68 464.527C1191.52 379.956 1101.26 334.985 1030.29 377.017C971.109 412.064 956.297 483.647 953.797 561.655C947.587 755.413 1197.56 941.828 936.039 1140.66C745.771 1285.32 321.926 950.737 134.536 1202.19C-6.68295 1391.68 -53.4837 1655.38 131.935 1760.5C478.381 1956.91 1124.19 1515 1201.28 1997.83C1273.66 2451.23 100.805 1864.7 303.794 2668.89"
        stroke="url(#gradient)"
        strokeWidth="3"
        fill="none"
        style={{
          pathLength,
          strokeDasharray: "20 20",
          strokeDashoffset: useTransform(pathLength, (value) => (1 - value) * 1000),
        }}
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{
          duration: 3,
          ease: "easeInOut",
        }}
      />
      <defs>
        <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.8" />
          <stop offset="50%" stopColor="#6366F1" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.4" />
        </linearGradient>
      </defs>
    </svg>
  )
}

export default function HomePage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [showContent, setShowContent] = useState(false)

  useEffect(() => {
    if (!loading) {
      if (user) {
        // User is logged in, check setup status
        const savedConfig = localStorage.getItem("appConfig")
        if (savedConfig) {
          const parsedConfig = JSON.parse(savedConfig)
          if (parsedConfig.excelPath && parsedConfig.storagePath && parsedConfig.webhookUrl) {
            // Setup is complete, redirect to dashboard
            router.push("/dashboard")
            return
          } else {
            // Setup is incomplete, redirect to setup
            router.push("/setup")
            return
          }
        } else {
          // No config found, redirect to setup
          router.push("/setup")
          return
        }
      } else {
        // User not logged in, show landing page
        setShowContent(true)
      }
    }
  }, [user, loading, router])

  // Show loading state while checking authentication
  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    )
  }

  // Show landing page for non-authenticated users
  if (!user && showContent) {
    return (
      <div className="min-h-screen bg-black dark:bg-black relative overflow-hidden">
        {/* Animated Background Line */}
        <DemoSkiper19 />
        
        {/* Header */}
        <header className="bg-black/80 dark:bg-black/80 backdrop-blur-sm border-b border-gray-800 dark:border-gray-800 relative z-10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between items-center py-4">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 flex items-center justify-center">
                  <Image 
                    src="/icon.png" 
                    alt="GSTR-2B Automation Logo" 
                    width={32}
                    height={32}
                    className="w-8 h-8"
                  />
                </div>
                <h1 className="text-xl font-bold text-white dark:text-white">GSTR-2B Automation</h1>
              </div>
              <Button 
                onClick={() => router.push("/login")}
                className="bg-blue-600 hover:bg-blue-700 text-white"
              >
                Get Started
              </Button>
            </div>
          </div>
        </header>

        {/* Hero Section */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 relative z-10">
          <div className="text-center mb-16">
            <motion.div
              className="flex justify-center mb-8"
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5 }}
            >
              <Image 
                src="/icon.png" 
                alt="GSTR-2B Automation Logo" 
                width={80}
                height={80}
                className="w-20 h-20"
              />
            </motion.div>
            <motion.h2 
              className="text-4xl md:text-6xl font-bold text-white dark:text-white mb-6"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              Automate Your
              <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent"> GSTR-2B </span>
              Processing
            </motion.h2>
            <motion.p 
              className="text-xl text-gray-300 dark:text-gray-300 mb-8 max-w-3xl mx-auto"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
            >
              Streamline your GST return filing with our intelligent automation platform. 
              Process multiple clients, download files automatically, and send email notifications - all in one place.
            </motion.p>
            <motion.div 
              className="flex flex-col sm:flex-row gap-4 justify-center"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.4 }}
            >
              <Button 
                size="lg"
                onClick={() => router.push("/login")}
                className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-3 text-lg"
              >
                Start Processing
              </Button>
              <Button 
                size="lg"
                variant="outline"
                className="border-gray-600 text-gray-300 hover:text-white hover:bg-gray-800 dark:text-gray-300 px-8 py-3 text-lg"
              >
                Learn More
              </Button>
            </motion.div>
          </div>

          {/* Features Grid */}
          <motion.div 
            className="grid md:grid-cols-3 gap-8 mb-16"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.6 }}
          >
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.8 }}
            >
              <Card className="p-6 bg-gray-900/60 dark:bg-gray-900/60 backdrop-blur-sm border-gray-700 dark:border-gray-700">
                <div className="w-12 h-12 bg-blue-900/50 dark:bg-blue-900/50 rounded-lg flex items-center justify-center mb-4">
                  <svg className="w-6 h-6 text-blue-400 dark:text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-white dark:text-white mb-2">Lightning Fast</h3>
                <p className="text-gray-300 dark:text-gray-300">
                  Process hundreds of GSTR-2B returns in minutes with our optimized automation engine.
                </p>
              </Card>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 1.0 }}
            >
              <Card className="p-6 bg-gray-900/60 dark:bg-gray-900/60 backdrop-blur-sm border-gray-700 dark:border-gray-700">
                <div className="w-12 h-12 bg-green-900/50 dark:bg-green-900/50 rounded-lg flex items-center justify-center mb-4">
                  <svg className="w-6 h-6 text-green-400 dark:text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-white dark:text-white mb-2">100% Reliable</h3>
                <p className="text-gray-300 dark:text-gray-300">
                  Built-in error handling, retry mechanisms, and detailed logging ensure zero data loss.
                </p>
              </Card>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 1.2 }}
            >
              <Card className="p-6 bg-gray-900/60 dark:bg-gray-900/60 backdrop-blur-sm border-gray-700 dark:border-gray-700">
                <div className="w-12 h-12 bg-purple-900/50 dark:bg-purple-900/50 rounded-lg flex items-center justify-center mb-4">
                  <svg className="w-6 h-6 text-purple-400 dark:text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-white dark:text-white mb-2">Auto Email</h3>
                <p className="text-gray-300 dark:text-gray-300">
                  Automatically send processed files to clients via email with customizable templates.
                </p>
              </Card>
            </motion.div>
          </motion.div>

          {/* Key Features */}
          <div className="bg-gray-900/60 dark:bg-gray-900/60 backdrop-blur-sm rounded-xl p-8 border border-gray-700 dark:border-gray-700">
            <h3 className="text-2xl font-bold text-white dark:text-white mb-6 text-center">
              Everything You Need for GSTR-2B Processing
            </h3>
            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="flex items-start space-x-3">
                  <div className="w-5 h-5 bg-blue-600 rounded-full flex-shrink-0 mt-1"></div>
                  <div>
                    <h4 className="font-semibold text-white dark:text-white">Batch Processing</h4>
                    <p className="text-gray-300 dark:text-gray-300">Upload Excel files with multiple client data and process them all at once.</p>
                  </div>
                </div>
                <div className="flex items-start space-x-3">
                  <div className="w-5 h-5 bg-blue-600 rounded-full flex-shrink-0 mt-1"></div>
                  <div>
                    <h4 className="font-semibold text-white dark:text-white">Real-time Streaming</h4>
                    <p className="text-gray-300 dark:text-gray-300">Watch your files being processed in real-time with live progress updates.</p>
                  </div>
                </div>
                <div className="flex items-start space-x-3">
                  <div className="w-5 h-5 bg-blue-600 rounded-full flex-shrink-0 mt-1"></div>
                  <div>
                    <h4 className="font-semibold text-white dark:text-white">Smart Organization</h4>
                    <p className="text-gray-300 dark:text-gray-300">Files automatically organized by year, quarter, month, and client folders.</p>
                  </div>
                </div>
              </div>
              <div className="space-y-4">
                <div className="flex items-start space-x-3">
                  <div className="w-5 h-5 bg-blue-600 rounded-full flex-shrink-0 mt-1"></div>
                  <div>
                    <h4 className="font-semibold text-white dark:text-white">Webhook Integration</h4>
                    <p className="text-gray-300 dark:text-gray-300">Connect with external systems and email services via webhooks.</p>
                  </div>
                </div>
                <div className="flex items-start space-x-3">
                  <div className="w-5 h-5 bg-blue-600 rounded-full flex-shrink-0 mt-1"></div>
                  <div>
                    <h4 className="font-semibold text-white dark:text-white">Detailed Logging</h4>
                    <p className="text-gray-300 dark:text-gray-300">Complete audit trail with activity logs and webhook monitoring.</p>
                  </div>
                </div>
                <div className="flex items-start space-x-3">
                  <div className="w-5 h-5 bg-blue-600 rounded-full flex-shrink-0 mt-1"></div>
                  <div>
                    <h4 className="font-semibold text-white dark:text-white">Error Recovery</h4>
                    <p className="text-gray-300 dark:text-gray-300">Robust error handling with retry mechanisms and detailed error reporting.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* CTA Section */}
          <div className="text-center mt-16">
            <h3 className="text-3xl font-bold text-white dark:text-white mb-4">
              Ready to Streamline Your GST Processing?
            </h3>
            <p className="text-xl text-gray-300 dark:text-gray-300 mb-8">
              Join thousands of tax professionals who trust our automation platform.
            </p>
            <Button 
              size="lg"
              onClick={() => router.push("/login")}
              className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white px-8 py-3 text-lg"
            >
              Get Started Now
            </Button>
          </div>
        </main>

        {/* Footer */}
        <footer className="bg-black/60 dark:bg-black/60 backdrop-blur-sm border-t border-gray-800 dark:border-gray-800 mt-16 relative z-10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div className="text-center text-gray-400 dark:text-gray-400">
              <p>&copy; 2025 GSTR-2B Automation Platform. All rights reserved.</p>
            </div>
          </div>
        </footer>
      </div>
    )
  }

  return null
}
