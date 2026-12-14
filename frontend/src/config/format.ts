const rubles = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' })
export const price = (amount: string) => rubles.format(Number(amount))
