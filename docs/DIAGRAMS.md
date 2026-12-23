# SalaryAll — Architecture, Database, Use Case & Timeline Diagrams

All diagrams below reflect the actual implemented codebase (23 SQLite 3 tables, Express REST API, React + Vite frontend, Electron desktop wrapper).

## 1. System Architecture Diagram

```mermaid
flowchart LR
  subgraph Client["Frontend (React + TypeScript + Vite)"]
    UI["Emerald Mint + Poppins UI<br/>(Admin & Employee Modules)"]
    I18N["LanguageContext<br/>(EN / नेपाली + BS/AD)"]
    AUTHCTX["AuthContext<br/>(In-memory JWT Bearer)"]
  end

  subgraph Desktop["Desktop Wrapper (Electron)"]
    MAIN["main.js / preload.js"]
  end

  subgraph Server["Backend (Node.js + Express)"]
    ROUTES["/api/* REST Router<br/>+ Rate Limiter + Zod"]
    RBAC["verifyToken + requireRole<br/>(Server-side RBAC)"]
    ENGINE["payrollService.js<br/>(TDS, SSF, EPF, CIT, LOP)"]
    PDF["PDFKit Payslip Engine"]
    AUDIT["auditService.js"]
  end

  subgraph DB["Database (SQLite 3 via sql.js)"]
    SQL["23 Relational Tables<br/>Parameterized Queries Only (No ORM)"]
  end

  MAIN --> UI
  UI --> I18N
  UI --> AUTHCTX
  AUTHCTX -->|Bearer JWT| ROUTES
  ROUTES --> RBAC
  RBAC --> ENGINE
  RBAC --> PDF
  RBAC --> AUDIT
  ENGINE --> SQL
  AUDIT --> SQL
  PDF --> SQL
```

## 2. Use Case Diagram

```mermaid
flowchart TB
  Admin(["Administrator"])
  Emp(["Employee"])

  subgraph SalaryAll["SalaryAll Payroll System"]
    UC1(["Common Login (Email/ID + Role Check)"])
    UC2(["Request Password Reset"])
    UC3(["Manage Employees, Departments & Designations"])
    UC4(["Configure Salary Structures & Effective-Dated Tax Rules"])
    UC5(["Approve Leave & Track Attendance"])
    UC6(["Generate, Adjust & Finalize Monthly Payroll"])
    UC7(["Record Bank/Cash Payments & Export CSV/PDF"])
    UC8(["Configure Company Info, EN/NE Language & BS/AD"])
    UC9(["View Own Profile, Salary & Statutory Details"])
    UC10(["Self Check-In & Apply for Leave"])
    UC11(["View & Download Own PDF Payslips"])
    UC12(["View Own Payment History & Change Password"])
  end

  Admin --> UC1
  Admin --> UC2
  Admin --> UC3
  Admin --> UC4
  Admin --> UC5
  Admin --> UC6
  Admin --> UC7
  Admin --> UC8

  Emp --> UC1
  Emp --> UC2
  Emp --> UC9
  Emp --> UC10
  Emp --> UC11
  Emp --> UC12
```

## 3. Entity Relationship (ER) Diagram

```mermaid
erDiagram
  COMPANIES ||--|| PAYROLL_SETTINGS : configures
  DEPARTMENTS ||--o{ EMPLOYEES : assigns
  DESIGNATIONS ||--o{ EMPLOYEES : defines
  USERS ||--o| EMPLOYEES : authenticates
  USERS ||--o{ AUDIT_LOGS : generates
  USERS ||--o{ PASSWORD_RESET_REQUESTS : requests
  EMPLOYEES ||--o{ SALARY_STRUCTURES : has
  EMPLOYEES ||--o{ ATTENDANCE : logs
  EMPLOYEES ||--o{ LEAVE_BALANCES : holds
  EMPLOYEES ||--o{ LEAVE_REQUESTS : submits
  LEAVE_TYPES ||--o{ LEAVE_BALANCES : categorizes
  LEAVE_TYPES ||--o{ LEAVE_REQUESTS : categorizes
  EMPLOYEES ||--o{ PAYROLL : receives
  EMPLOYEES ||--o{ BONUSES : awarded
  EMPLOYEES ||--o{ DEDUCTIONS : charged
  EMPLOYEES ||--o{ SALARY_ADVANCES : takes
  PAYROLL ||--o{ PAYROLL_DETAILS : itemizes
  PAYROLL ||--o{ PAYMENTS : settled_by
  PAYROLL ||--o| PAYSLIPS : generates
  SALARY_COMPONENTS ||--o{ PAYROLL_DETAILS : references
  TAX_SLABS ||--o{ TAX_RULES : synced_with
```

## 4. Database Schema Diagram (Core Tables)

```mermaid
classDiagram
  class users {
    +INT id PK
    +TEXT email UNIQUE
    +TEXT password_hash
    +TEXT role (admin|employee)
    +INT is_active
    +TEXT last_login
  }
  class employees {
    +INT id PK
    +INT user_id FK
    +TEXT employee_code UNIQUE
    +TEXT first_name
    +TEXT last_name
    +TEXT marital_status
    +TEXT pan_number
    +INT enroll_ssf
    +INT enroll_epf
    +DECIMAL cit_monthly_amount
  }
  class salary_structures {
    +INT id PK
    +INT employee_id FK
    +DECIMAL basic_salary
    +DECIMAL housing_allowance
    +DECIMAL transport_allowance
    +DECIMAL medical_allowance
    +TEXT effective_from
    +INT is_current
  }
  class tax_slabs {
    +INT id PK
    +TEXT slab_name UNIQUE
    +TEXT marital_status
    +DECIMAL min_annual_income
    +DECIMAL max_annual_income
    +DECIMAL tax_rate_percent
    +TEXT fiscal_year
    +TEXT effective_from
    +TEXT effective_to
  }
  class payroll {
    +INT id PK
    +INT employee_id FK
    +INT pay_month
    +INT pay_year
    +INT bs_year
    +INT bs_month
    +DECIMAL gross_salary
    +DECIMAL tax_deduction
    +DECIMAL ssf_employee
    +DECIMAL ssf_employer
    +DECIMAL epf_employee
    +DECIMAL epf_employer
    +DECIMAL cit_deduction
    +DECIMAL advance_deduction
    +DECIMAL net_salary
    +TEXT status
  }
  class payroll_details {
    +INT id PK
    +INT payroll_id FK
    +TEXT component_code
    +TEXT component_name
    +TEXT component_type
    +DECIMAL amount
  }
  class payments {
    +INT id PK
    +INT payroll_id FK
    +DECIMAL amount_paid
    +TEXT payment_method
    +TEXT transaction_reference
    +TEXT payment_date
    +INT paid_by FK
  }
  class payslips {
    +INT id PK
    +INT payroll_id FK UNIQUE
    +TEXT payslip_number UNIQUE
    +TEXT generated_at
  }

  users "1" --> "0..1" employees
  employees "1" --> "*" salary_structures
  employees "1" --> "*" payroll
  payroll "1" --> "*" payroll_details
  payroll "1" --> "*" payments
  payroll "1" --> "0..1" payslips
```

## 5. Project Timeline (Gantt Chart)

```mermaid
gantt
  title SalaryAll BCA Semester II Development Schedule
  dateFormat  YYYY-MM-DD
  section Planning & Design
    Requirement Analysis & Nepal Compliance :done, a1, 2026-09-01, 10d
    Database Schema & ER Design (SQLite 3)  :done, a2, after a1, 10d
    UI/UX Wireframes (Emerald Mint Theme)   :done, a3, after a2, 8d
  section Core Implementation
    Express API & Parameterized SQL Layer   :done, b1, after a3, 18d
    Payroll Calculation Engine (TDS/SSF/EPF):done, b2, after b1, 14d
    React Admin & Employee Portals          :done, b3, after b2, 20d
  section Enhancements & Verification
    Role-Verified Login & Employee ID Auth  :done, c1, after b3, 6d
    Effective-Dated Tax Rules & Details     :done, c2, after c1, 5d
    Bilingual EN/NE & Payment History       :done, c3, after c2, 5d
    Testing, Security Review & Documentation:active, c4, after c3, 6d
```
