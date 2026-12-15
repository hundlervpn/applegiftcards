export const validEmail = (email: string) =>
  email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
export const validPassword = (password: string) =>
  [...password].length >= 8 &&
  /\p{L}/u.test(password) &&
  /\p{Nd}/u.test(password) &&
  new TextEncoder().encode(password).length <= 72
