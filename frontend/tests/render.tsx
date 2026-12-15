import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { createStore } from '@/store'
import { appRoutes } from '@/router'
export function openApp(path = '/') {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] })
  const store = createStore()
  const view = render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  )
  return { router, store, user: userEvent.setup(), ...view }
}
