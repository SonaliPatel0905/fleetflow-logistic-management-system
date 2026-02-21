# 🚛 FleetFlow — Fleet Management Platform

A full-stack fleet management solution built for transport and logistics companies to manage vehicles, drivers, trips, maintenance, and expenses — with role-based access control and real-time analytics.

---

## 🎯 Features

| Module | Capabilities |
|---|---|
| **Vehicles** | Add, edit, suspend, track odometer, maintenance status (OK / Due Soon / Overdue) |
| **Drivers** | Manage profiles, license tracking, safety scores with color-coded indicators |
| **Trips** | Create, assign vehicle + driver, track In Progress → Completed |
| **Maintenance** | Schedule preventive / corrective / repair / inspection, auto-create expenses on completion |
| **Expenses** | Track fuel, tolls, repairs, insurance, parking — with auto-entries from maintenance |
| **Analytics** | KPI dashboard, fleet status charts, driver availability, cost breakdowns |
| **RBAC** | 4 roles with granular page + action permissions |
| **Security** | JWT auth, bcrypt hashing, rate limiting, CSP, XSS protection, UUID validation |

---

## 👥 User Roles

| Role | Access |
|---|---|
| **Fleet Manager** | Full access — manage vehicles, drivers, trips, maintenance, expenses, analytics. Can register new users. |
| **Dispatcher** | Create & manage trips, view vehicles & drivers, add expenses |
| **Safety Officer** | Monitor driver compliance, schedule & complete maintenance, view safety scores |
| **Financial Analyst** | View expenses, analytics, and fleet data (read-only + expense creation) |

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Backend** | Node.js, Express.js |
| **Database** | PostgreSQL |
| **Frontend** | Vanilla HTML/CSS/JS (SPA) |
| **Auth** | JWT (jsonwebtoken), bcrypt |
| **Validation** | Joi |
| **Security** | Helmet, CORS, express-rate-limit |
| **Logging** | Winston |
| **Charts** | Chart.js |

---

## 📁 Project Structure

```
FleetFlow/
├── server.js                    # Express entry point
├── .env                         # Environment configuration
├── package.json
│
├── public/                      # Frontend (SPA)
│   ├── index.html               # Single page shell
│   ├── css/
│   │   └── styles.css           # Dark theme design system
│   └── js/
│       ├── app.js               # Router, API client, auth, RBAC
│       └── pages/
│           ├── dashboard.js     # KPI cards, charts, compliance
│           ├── vehicles.js      # Fleet management
│           ├── drivers.js       # Driver management
│           ├── trips.js         # Trip management
│           ├── maintenance.js   # Maintenance scheduling
│           ├── expenses.js      # Expense tracking
│           └── analytics.js     # Analytics & reports
│
└── src/                         # Backend
    ├── db/
    │   ├── pool.js              # PostgreSQL connection pool
    │   ├── migrate.js           # Schema migrations
    │   └── seed.js              # Sample data seeder
    ├── middleware/
    │   ├── auth.js              # JWT authentication
    │   ├── rbac.js              # Role-based access control
    │   ├── validate.js          # Joi validation
    │   ├── validateUUID.js      # UUID param validation
    │   └── errorHandler.js      # Centralized error handling
    ├── routes/
    │   ├── auth.routes.js       # Login, register, profile
    │   ├── vehicle.routes.js    # Vehicle CRUD + status
    │   ├── driver.routes.js     # Driver CRUD + status
    │   ├── trip.routes.js       # Trip lifecycle
    │   ├── maintenance.routes.js# Maintenance scheduling
    │   ├── expense.routes.js    # Expense tracking
    │   └── analytics.routes.js  # Dashboard stats
    ├── services/
    │   ├── vehicle.service.js   # Vehicle business logic
    │   ├── driver.service.js    # Driver business logic
    │   ├── trip.service.js      # Trip business logic
    │   ├── maintenance.service.js # Maintenance + auto-expense
    │   └── expense.service.js   # Expense business logic
    └── utils/
        ├── errors.js            # Custom error classes
        └── logger.js            # Winston logger
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** v18+
- **PostgreSQL** v14+

### 1. Clone & Install

```bash
git clone <repository-url>
cd FleetFlow
npm install
```

### 2. Configure Environment

Create a `.env` file:

```env
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=fleetflow
DB_USER=postgres
DB_PASSWORD=your_password
JWT_SECRET=your_random_64_char_hex_secret
JWT_EXPIRES_IN=2h
BCRYPT_ROUNDS=12
LOG_LEVEL=info
NODE_ENV=development
```

> Generate a secure JWT secret:
> ```bash
> node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
> ```

### 3. Create Database

```sql
CREATE DATABASE fleetflow;
```

### 4. Start the Server

```bash
node server.js
```

The server will automatically run migrations on startup.

### 5. Seed Sample Data (Optional)

```bash
node src/db/seed.js
```

### 6. Open the App

Visit **[http://localhost:3000](http://localhost:3000)**

---

## 🔑 Default Credentials

| Role | Email | Password |
|---|---|---|
| Fleet Manager | `manager@fleetflow.io` | `fleet123` |
| Dispatcher | `dispatcher@fleetflow.io` | `fleet123` |
| Safety Officer | `safety@fleetflow.io` | `fleet123` |
| Financial Analyst | `finance@fleetflow.io` | `fleet123` |

---

## 📋 API Endpoints

### Auth
| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | `/api/auth/register` | Register user | Fleet Manager only |
| POST | `/api/auth/login` | Login | Public |
| GET | `/api/auth/me` | Get profile | JWT |

### Vehicles
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/vehicles` | List all vehicles |
| GET | `/api/vehicles/available` | List available vehicles |
| GET | `/api/vehicles/:id` | Get vehicle details |
| POST | `/api/vehicles` | Add vehicle |
| PUT | `/api/vehicles/:id` | Update vehicle |
| PATCH | `/api/vehicles/:id/status` | Change status |
| DELETE | `/api/vehicles/:id` | Delete vehicle |

### Drivers
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/drivers` | List all drivers |
| GET | `/api/drivers/available` | List available drivers |
| POST | `/api/drivers` | Add driver |
| PUT | `/api/drivers/:id` | Update driver |
| PATCH | `/api/drivers/:id/status` | Change status |
| DELETE | `/api/drivers/:id` | Delete driver |

### Trips
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/trips` | List all trips |
| POST | `/api/trips` | Create trip |
| PATCH | `/api/trips/:id/status` | Update trip status |

### Maintenance
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/maintenance` | List records |
| POST | `/api/maintenance` | Schedule maintenance |
| POST | `/api/maintenance/:id/complete` | Complete maintenance |

### Expenses
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/expenses` | List expenses |
| GET | `/api/expenses/summary` | Expense summary |
| POST | `/api/expenses` | Add expense |

### Analytics
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/analytics/stats` | Dashboard KPIs |

---

## 🔒 Security

- **Authentication**: JWT with 2-hour expiry
- **Password Hashing**: bcrypt (12 rounds)
- **Rate Limiting**: 10 req/15min on auth, 200 req/15min on API
- **Input Validation**: Joi schemas on all write endpoints
- **XSS Protection**: HTML escaping on all rendered data
- **SQL Injection**: Parameterized queries throughout
- **CORS**: Restricted to application origin
- **CSP**: Content Security Policy via Helmet
- **UUID Validation**: Route param validation middleware
- **Audit Logging**: All CRUD operations logged with user ID

---

## 📄 License

Built for the Odoo Hackathon 2026.
