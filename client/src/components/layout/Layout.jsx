import { useEffect } from 'react'
import { Outlet, ScrollRestoration, useLocation } from 'react-router'
import { AnnouncementBar, Header, MobileMenu } from './Header'
import { Footer } from './Footer'
import { CartDrawer, CookieBanner, SearchOverlay, Toaster } from './Overlays'
import { usePrefs } from '../../store'
import { initAnalytics, trackPage } from '../../lib/analytics'
import { DemoBanner } from './DemoBanner'

// Analytics only after consent; one page_view per route change
function useAnalytics() {
  const consent = usePrefs((s) => s.cookieConsent)
  const { pathname } = useLocation()
  useEffect(() => {
    if (consent === 'all') initAnalytics()
  }, [consent])
  useEffect(() => {
    const t = setTimeout(() => trackPage(pathname), 300) // after the page title updates
    return () => clearTimeout(t)
  }, [pathname, consent])
}

export function Layout() {
  useAnalytics()
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-white">
        Skip to content
      </a>
      <DemoBanner />
      <AnnouncementBar />
      <Header />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <MobileMenu />
      <CartDrawer />
      <SearchOverlay />
      <CookieBanner />
      <Toaster />
      <ScrollRestoration />
    </div>
  )
}

// Minimal chrome for checkout — fewer distractions = higher conversion.
export function CheckoutLayout() {
  useAnalytics()
  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <DemoBanner checkout />
      <Outlet />
      <Toaster />
      <ScrollRestoration />
    </div>
  )
}
