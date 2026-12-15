const rubles = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' })
export const price = (amount: string) => rubles.format(Number(amount))

const formatter = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })
export const dateTime = (value: string) => formatter.format(new Date(value))
