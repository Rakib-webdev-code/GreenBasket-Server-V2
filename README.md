# 🧺 GreenBasket — Server

REST API for the GreenBasket grocery marketplace and delivery system.

**Live site:** https://green-basket-client-v2.vercel.app  
**Live API:** https://green-basket-server-v2.vercel.app  
**Client repository:** https://github.com/Rakib-webdev-code/GreenBasket-Client-V2  
**Server repository:** https://github.com/Rakib-webdev-code/GreenBasket-Server-V2  

## ✨ Key Features

- Authentication with Better Auth: email/password, Google sign-in, password reset and database sessions in HTTP-only cookies
- Role-based access for customers, store managers and admins
- Store, category, product and order management with stock control
- SSLCommerz payment with server-side verification
- Wishlist API for customers
- Coupons with backend discount calculation, expiry and usage limits
- Product reviews and average ratings, limited to verified buyers
- MongoDB analytics for dashboards
- Google Gemini grocery assistant
- Cloudinary image upload
- Rate limiting and security headers

## 🧭 Main Routes

| Route | Purpose |
| --- | --- |
| `/api/v1/wishlist` | Saved products (customer) |
| `/api/v1/coupons` | Manage coupons (admin) |
| `/api/v1/coupons/validate` | Check a coupon (customer) |
| `/api/v1/reviews/product/:productId` | Read and write reviews |

## 📦 NPM Packages

| Package | Use |
| --- | --- |
| express, cors, cookie-parser | API server |
| mongoose | MongoDB models and queries |
| better-auth, @better-auth/mongo-adapter | Authentication and sessions |
| bcryptjs | Password hashing |
| zod | Request and environment validation |
| helmet, express-rate-limit | Security |
| multer, cloudinary | Image upload |
| dotenv | Environment variables |
| typescript, tsx | Development and build |

## 🚀 Run Locally

```bash
npm install
cp .env.example .env
npm run seed   # creates the first admin and the categories
npm run dev
```

The API runs at http://localhost:5000 with routes under `/api/v1`.

## 🔐 Environment Variables

| Group | Names |
| --- | --- |
| App | NODE_ENV, PORT, CLIENT_URL, FRONTEND_URL, BACKEND_URL |
| Database and auth | MONGODB_URI, BETTER_AUTH_SECRET, BETTER_AUTH_URL, GOOGLE_CLIENT_ID |
| Payment | SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASSWORD, SSLCOMMERZ_IS_LIVE |
| Images | CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET |
| AI and email | GEMINI_API_KEY, GEMINI_MODEL, RESEND_API_KEY, EMAIL_FROM |
| Orders | DELIVERY_FEE_BDT, FREE_DELIVERY_THRESHOLD_BDT |
| Seed | SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD |
