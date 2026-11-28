import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { router } from './router'
import { useAuth, useCatalog, useSiteInfo } from './store'
import './index.css'

// Restore the signed-in user (from the session cookie) and load categories once at startup
useAuth.getState().init()
useCatalog.getState().load()
useSiteInfo.getState().load()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
