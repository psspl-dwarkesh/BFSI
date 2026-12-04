// The shared password for the seeded role accounts, used by the seed script and by one-click sign-in.
// Override with SIGN_IN_PASSWORD on the server. Plain module: the seed script imports it under Node.
export const ROLE_PASSWORD = process.env.SIGN_IN_PASSWORD ?? 'Abhaya@2026';
