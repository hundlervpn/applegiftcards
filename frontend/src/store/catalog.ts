import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit'
import { getCatalog, type Product } from '@/api/catalog'
import { errorMessage } from '@/api/client'
export const available = (card: Product) => card.is_available && card.available_count > 0
export const loadCatalog = createAsyncThunk(
  'catalog/load',
  async (_, { signal, rejectWithValue }) => {
    try {
      return await getCatalog(signal)
    } catch (e) {
      return rejectWithValue(errorMessage(e))
    }
  },
)
interface CatalogState {
  items: Product[]
  selected: number | null
  request?: string
  error?: string
  changed: boolean
  ready: boolean
}
const initialState: CatalogState = { items: [], selected: null, changed: false, ready: false }
const catalog = createSlice({
  name: 'catalog',
  initialState,
  reducers: {
    selectCard(state, { payload }: PayloadAction<number>) {
      if (!state.ready || !state.items.some((p) => p.nominal_usd === payload && available(p)))
        return
      state.selected = payload
      state.changed = false
    },
  },
  extraReducers: (builder) =>
    builder
      .addCase(loadCatalog.pending, (state, action) => {
        state.request = action.meta.requestId
        state.ready = false
        state.error = undefined
      })
      .addCase(loadCatalog.fulfilled, (state, action) => {
        if (state.request !== action.meta.requestId) return
        state.items = action.payload
        state.request = undefined
        state.ready = true
        if (state.selected === null && !state.changed) {
          const preferred =
            state.items.find((p) => p.nominal_usd === 10 && available(p)) ??
            state.items.find(available)
          state.selected = preferred?.nominal_usd ?? null
        }
        if (
          state.selected !== null &&
          !state.items.some((p) => p.nominal_usd === state.selected && available(p))
        ) {
          state.selected = null
          state.changed = true
        }
      })
      .addCase(loadCatalog.rejected, (state, action) => {
        if (state.request !== action.meta.requestId) return
        state.request = undefined
        if (!action.meta.aborted)
          state.error = String(action.payload ?? 'Ошибка загрузки каталога.')
      }),
})
export const { selectCard } = catalog.actions
export default catalog.reducer
