// Google Analytics 4 — loaded ONLY after the visitor clicks "Accept all" on the cookie banner.
// Set VITE_GA_ID=G-XXXXXXX in client/.env to enable.
const GA_ID = import.meta.env.VITE_GA_ID
let loaded = false

export function initAnalytics() {
  if (!GA_ID || loaded) return
  loaded = true
  window.dataLayer = window.dataLayer || []
  window.gtag = function gtag() {
    window.dataLayer.push(arguments) // eslint-disable-line prefer-rest-params
  }
  window.gtag('js', new Date())
  window.gtag('config', GA_ID, { send_page_view: false, anonymize_ip: true })
  const s = document.createElement('script')
  s.async = true
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`
  document.head.appendChild(s)
}

export const trackPage = (path) => loaded && window.gtag('event', 'page_view', { page_path: path, page_title: document.title })
export const trackEvent = (name, params) => loaded && window.gtag('event', name, params)
