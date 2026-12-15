import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { useDispatch, useSelector } from 'react-redux'

import catalog from './catalog'
const notice = createSlice({
  name: 'notice',
  initialState: { message: '' },
  reducers: {
    setNotice(state, action: PayloadAction<string>) {
      state.message = action.payload
    },
  },
})
export const { setNotice } = notice.actions
export const createStore = () =>
  configureStore({ reducer: { notice: notice.reducer, catalog }, devTools: import.meta.env.DEV })
export type AppStore = ReturnType<typeof createStore>
export type RootState = ReturnType<AppStore['getState']>
export type AppDispatch = AppStore['dispatch']
export const useAppSelector = useSelector.withTypes<RootState>()
export const useAppDispatch = useDispatch.withTypes<AppDispatch>()
export const selectNotice = (state: RootState) => state.notice.message
