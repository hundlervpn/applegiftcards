import { RouterProvider } from 'react-router-dom'
import { Provider } from 'react-redux'
import { createStore } from '@/store'
import { makeRouter } from '@/router'

const store = createStore()
const router = makeRouter()
export default function App() {
  return (
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  )
}
