import { lazy } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router-dom'
import { Layout, AccountLayout, ErrorPage } from '@/components/Layout'
import { routes } from '@/config/routes'

const Catalog = lazy(() => import('@/pages/Catalog'))
const Guide = lazy(() => import('@/pages/Guide'))
const Login = lazy(() => import('@/pages/Login'))
const Register = lazy(() => import('@/pages/Register'))
const Orders = lazy(() => import('@/pages/Orders'))
const Subscriptions = lazy(() => import('@/pages/Subscriptions'))
const Support = lazy(() => import('@/pages/Support'))
const Profile = lazy(() => import('@/pages/Profile'))
const Checkout = lazy(() => import('@/pages/Checkout'))
const Payment = lazy(() => import('@/pages/Payment'))

export const appRoutes: RouteObject[] = [
  {
    element: <Layout />,
    errorElement: <ErrorPage />,
    children: [
      {
        errorElement: <ErrorPage />,
        children: [
          { path: routes.catalog, element: <Catalog /> },
          { path: routes.activate, element: <Guide /> },
          { path: routes.help, element: <Guide support /> },
          { path: routes.login, element: <Login /> },
          { path: routes.register, element: <Register /> },
          { path: routes.checkout, element: <Checkout /> },
          { path: routes.payment, element: <Payment /> },
          {
            element: <AccountLayout />,
            children: [
              { path: routes.orders, element: <Orders /> },
              { path: routes.subscriptions, element: <Subscriptions /> },
              { path: routes.support, element: <Support /> },
              { path: routes.profile, element: <Profile /> },
            ],
          },
          { path: '*', element: <ErrorPage missing /> },
        ],
      },
    ],
  },
]
export const makeRouter = () => createBrowserRouter(appRoutes)
