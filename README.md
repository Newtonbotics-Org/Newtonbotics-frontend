# NewtonBotics Frontend (Member & Public Website)

The public and member-facing web application for the **NewtonBotics Robotics Lab** (`newtonbotics.in`), built with Next.js 15 (App Router), React 18, and Tailwind CSS.

## Purpose

- **Public showcase**: Club overview, projects, events, workshops, achievements, team, media gallery, 3D printing/engraving orders, and contact pages.
- **Member portal** (primarily read-only with self-service requests): Members can browse Lab inventory, submit checkout requests, track their own checkouts/projects/reimbursements under **My activity**, pitch projects with a Bill of Materials (BoM), and review lab SOPs and safety rules.

## Navigation & Member Workflows

1. **Lab inventory (`/Inventory`)**
   - Read-only catalogue showing item name, photo, category, description, fixed storage location, available quantity, status (`Available`, `Low stock`, `Issued`, `Under repair`), and safety badges (`Lithium`, `High-voltage`, `Chemical`).
   - Internal fields (`unitValue`, Damaged/Lost records) are hidden from members.
   - Filters for category, status, storage location, and search.
   - **Request item**: Submits a pending checkout request (`POST /api/inventory/equipment/:id/request`) with quantity, project, mandatory expected return date, reason, and mandatory safety rule acknowledgement for safety-tagged items. Does not alter stock until issued by an Inventory Manager.

2. **My activity (`/my-activity`)**
   - **Checkouts tab**: Displays only the logged-in member's checkouts (`Requested`, `Approved`, `Issued`, `Overdue`, `Returned`), highlights overdue items in red, and allows extension requests and damage/loss reports. Members cannot mark their own items as returned.
   - **Projects tab**: Displays submitted project proposals and review statuses.
   - **Reimbursements tab**: Includes the notice *"Keep the original bill until the request is closed."*, a new reimbursement form (project/event, amount, purchase date, description, mandatory Cloudinary bill upload), edit/withdraw while `Submitted`, and resubmit with rejection reason when `Rejected`.

3. **Pitch a project (`/projectRequest`)**
   - Includes a **Bill of Materials (BoM)** selector backed by Lab inventory, displaying live available stock and flagging insufficient quantities as **Needs procurement**.

4. **Resources (`/Resources`)**
   - Provides lab Standard Operating Procedures (SOPs), safety rules (Lithium, High-voltage, Chemical), inventory checkout rules, and searchable shared lab resources.

## Authentication & Role-Based Access

- JWT bearer authentication via `src/lib/auth.js` and `AuthContext`.
- Signed-in members only access their own checkouts, project proposals, and reimbursements; all authorization and ownership checks are enforced on the backend (`Newtonbotics-server`).
- Cloudinary uploads are signed via `/api/cloudinary/sign` with folder-scoped policies (`newtonbotics/profile`, `newtonbotics/project-documents`, `newtonbotics/reimbursements`).

## Environment Setup

Create `.env.local` with:

```env
NEXT_PUBLIC_API_URL=http://localhost:3006/api
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=your_cloud_name
NEXT_PUBLIC_CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret
```

## Development, Testing & Build Commands

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Run ESLint
npm run lint

# Run unit tests
node --test src/__tests__/*.test.mjs tests/*.test.mjs

# Production build
npm run build
npm start
```

## Backend API Integration

The frontend communicates with `Newtonbotics-server` at `NEXT_PUBLIC_API_URL`:
- `/api/auth/*` — login, token refresh, current user profile (`/auth/me`)
- `/api/inventory/*` — equipment catalogue, `/inventory/locations`, `/inventory/equipment/:id/request`, `/inventory/checkouts/my`, `/inventory/checkouts/:id/extension`, `/inventory/checkouts/:id/damage-loss`
- `/api/project-requests/*` — project proposals and BoM submission
- `/api/reimbursements/*` — member reimbursement CRUD, withdrawal, and resubmission
