# CaféHub mobile

The Expo app uses the same server as CaféHub web. It supports discovery, menus, sign-in, pickup checkout, order status and pending cancellation. Create an account on web or sign in with a development seed.

1. Start the configured CaféHub server on an address your phone can reach, for example `npm.cmd run dev -- --hostname 0.0.0.0 --port 3001` on a trusted local network.
2. In `mobile`, copy `.env.example` to `.env` and replace the example IP with your computer's LAN IP and actual server port. Use an HTTPS backend for production. A phone cannot reach your computer at its own `localhost`.
3. Use `npm.cmd install` and `npm.cmd start` in `mobile`. Open the project with a development client compatible with Expo SDK 54. An Android emulator can also connect through `10.0.2.2` when the backend runs on its host.

The app gets public listings from `GET /api/catalog` and a menu from `GET /api/catalog/:slug/menu`. Login uses `POST /api/auth/login` with `client: "mobile"`, then saves the expiring token in the device's secure storage. Protected order requests pass the token as a bearer credential and use the same pricing, access, and state checks as web checkout.
