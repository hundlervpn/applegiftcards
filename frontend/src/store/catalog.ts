import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit'
import { getCatalog, type Product } from '@/api/catalog'
import { errorMessage } from '@/api/client'
export const available = (card: Product) => card.is_available && card.available_count > 0
export const loadCatalog = createAsyncThunk(
  'catalog/load',
  async (_: number | undefined, { signal, rejectWithValue }) => {
    try {
      return await getCatalog(signal)
    } catch (e) {
      return rejectWithValue(errorMessage(e))
    }
  },
)
export const regions = {
  US: { name: 'США', currency: 'USD' },
  TR: { name: 'Турция', currency: 'TRY' },
  DE: { name: 'Германия', currency: 'EUR' },
  PL: { name: 'Польша', currency: 'PLN' },
}
export type Region = keyof typeof regions

interface CatalogState {
  region: Region
  items: Product[]
  selected: number | null
  request?: string
  error?: string
  selectionReset?: 'region' | 'soldOut'
  ready: boolean
}
const initialState: CatalogState = { region: 'US', items: [], selected: null, ready: false }
const catalog = createSlice({
  name: 'catalog',
  initialState,
  reducers: {
    selectRegion(state, { payload }: PayloadAction<Region>) {
      if (state.region === payload) return
      state.region = payload
      state.selected = null
      state.selectionReset = 'region'
      state.items = []
      state.error = undefined
      state.request = undefined
      state.ready = false
    },
    selectCard(state, { payload }: PayloadAction<number>) {
      if (!state.ready || !state.items.some((p) => p.nominal_usd === payload && available(p)))
        return
      state.selected = payload
      state.selectionReset = undefined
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
        if (action.meta.arg !== undefined && state.selectionReset !== 'region') {
          state.selected = action.meta.arg
          state.selectionReset = undefined
        }
        if (state.selected === null && !state.selectionReset) {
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
          state.selectionReset = 'soldOut'
        }
      })
      .addCase(loadCatalog.rejected, (state, action) => {
        if (state.request !== action.meta.requestId) return
        state.request = undefined
        if (!action.meta.aborted)
          state.error = String(action.payload ?? 'Ошибка загрузки каталога.')
      }),
})
export const { selectCard, selectRegion } = catalog.actions
export default catalog.reducer
