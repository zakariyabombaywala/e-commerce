import { createBrowserRouter } from 'react-router'
import { Layout, CheckoutLayout } from './components/layout/Layout'
import Home from './pages/Home'
import Shop from './pages/Shop'
import Product from './pages/Product'
import Cart from './pages/Cart'
import Checkout from './pages/Checkout'
import OrderSuccess from './pages/OrderSuccess'
import Wishlist from './pages/Wishlist'
import { Login, Register, ForgotPassword, ResetPassword } from './pages/Auth'
import { About, Contact, FAQ, SizeGuide, TrackOrder, NotFound } from './pages/Info'
import { AccountLayout, Dashboard, Orders, OrderDetail, Addresses, Profile } from './pages/account/Account'
import { PrivacyPolicy, Terms, RefundPolicy, ShippingPolicy, CookiePolicy } from './pages/legal/Legal'

// Admin pages are code-split so shoppers never download them
const adminFiles = {
  AdminLayout: () => import('./pages/admin/AdminLayout.jsx'),
  Dashboard: () => import('./pages/admin/Dashboard.jsx'),
  Orders: () => import('./pages/admin/Orders.jsx'),
  Products: () => import('./pages/admin/Products.jsx'),
  Manage: () => import('./pages/admin/Manage.jsx'),
}
const admin = (file, name) => ({
  lazy: async () => {
    const mod = await adminFiles[file]()
    return { Component: mod[name] || mod.default }
  },
})

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/shop', element: <Shop /> },
      { path: '/shop/:category', element: <Shop /> },
      { path: '/product/:slug', element: <Product /> },
      { path: '/cart', element: <Cart /> },
      { path: '/wishlist', element: <Wishlist /> },
      { path: '/login', element: <Login /> },
      { path: '/register', element: <Register /> },
      { path: '/forgot-password', element: <ForgotPassword /> },
      { path: '/reset-password', element: <ResetPassword /> },
      { path: '/order-success/:id', element: <OrderSuccess /> },
      { path: '/track-order', element: <TrackOrder /> },
      { path: '/about', element: <About /> },
      { path: '/contact', element: <Contact /> },
      { path: '/faq', element: <FAQ /> },
      { path: '/size-guide', element: <SizeGuide /> },
      { path: '/privacy-policy', element: <PrivacyPolicy /> },
      { path: '/terms', element: <Terms /> },
      { path: '/refund-policy', element: <RefundPolicy /> },
      { path: '/shipping-policy', element: <ShippingPolicy /> },
      { path: '/cookie-policy', element: <CookiePolicy /> },
      {
        path: '/account',
        element: <AccountLayout />,
        children: [
          { index: true, element: <Dashboard /> },
          { path: 'orders', element: <Orders /> },
          { path: 'orders/:id', element: <OrderDetail /> },
          { path: 'addresses', element: <Addresses /> },
          { path: 'profile', element: <Profile /> },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
  {
    path: '/admin',
    ...admin('AdminLayout', 'AdminLayout'),
    children: [
      { index: true, ...admin('Dashboard', 'default') },
      { path: 'orders', ...admin('Orders', 'AdminOrders') },
      { path: 'orders/:id', ...admin('Orders', 'AdminOrderDetail') },
      { path: 'products', ...admin('Products', 'AdminProducts') },
      { path: 'products/:id', ...admin('Products', 'AdminProductEditor') },
      { path: 'categories', ...admin('Manage', 'AdminCategories') },
      { path: 'customers', ...admin('Manage', 'AdminCustomers') },
      { path: 'customers/:id', ...admin('Manage', 'AdminCustomerDetail') },
      { path: 'coupons', ...admin('Manage', 'AdminCoupons') },
      { path: 'reviews', ...admin('Manage', 'AdminReviews') },
      { path: 'messages', ...admin('Manage', 'AdminMessages') },
      { path: 'subscribers', ...admin('Manage', 'AdminSubscribers') },
    ],
  },
  {
    element: <CheckoutLayout />,
    children: [{ path: '/checkout', element: <Checkout /> }],
  },
])
