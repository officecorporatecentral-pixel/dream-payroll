-- Dream Payroll — D1 schema (apply once; CREATE/INSERT are idempotent).
-- Database name: dream-payroll
-- Binding: DB

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS login_guard (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  fails INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS company (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  pan TEXT NOT NULL DEFAULT '',
  tan TEXT NOT NULL DEFAULT '',
  gstin TEXT NOT NULL DEFAULT '',
  pf_code TEXT NOT NULL DEFAULT '',
  esic_code TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS masters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  attribute TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (kind, name)
);

CREATE TABLE IF NOT EXISTS pay_heads (
  code TEXT PRIMARY KEY,
  series TEXT NOT NULL,
  head_type TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  on_payslip INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS structures (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  is_default INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS structure_rows (
  structure_code TEXT NOT NULL,
  code TEXT NOT NULL,
  basis TEXT NOT NULL,
  value TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (structure_code, code)
);

CREATE TABLE IF NOT EXISTS statutory (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pt_slabs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wage_from REAL NOT NULL,
  wage_to REAL,
  amount REAL NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS employees (
  employee_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  designation TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  work_location TEXT NOT NULL DEFAULT '',
  leave_scheme TEXT NOT NULL DEFAULT '',
  emp_status TEXT NOT NULL DEFAULT '',
  date_of_joining TEXT NOT NULL DEFAULT '',
  date_of_birth TEXT NOT NULL DEFAULT '',
  date_of_confirmation TEXT NOT NULL DEFAULT '',
  date_of_leaving TEXT NOT NULL DEFAULT '',
  reason_for_leaving TEXT NOT NULL DEFAULT '',
  mobile TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  pan TEXT NOT NULL DEFAULT '',
  aadhaar TEXT NOT NULL DEFAULT '',
  gender TEXT NOT NULL DEFAULT '',
  ctc REAL NOT NULL DEFAULT 0,
  pf_eligible INTEGER NOT NULL DEFAULT 0,
  esic_eligible INTEGER NOT NULL DEFAULT 0,
  structure_code TEXT NOT NULL DEFAULT 'STD',
  uan TEXT NOT NULL DEFAULT '',
  esic_ip TEXT NOT NULL DEFAULT '',
  bank_name TEXT NOT NULL DEFAULT '',
  account_no TEXT NOT NULL DEFAULT '',
  ifsc TEXT NOT NULL DEFAULT '',
  reporting_manager TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_emp_name ON employees (name);
CREATE INDEX IF NOT EXISTS idx_emp_doj ON employees (date_of_joining);
CREATE INDEX IF NOT EXISTS idx_emp_pan ON employees (pan);

CREATE TABLE IF NOT EXISTS runs (
  run_id TEXT PRIMARY KEY,
  month INTEGER NOT NULL,
  year INTEGER NOT NULL,
  period TEXT NOT NULL,
  status TEXT NOT NULL,
  total_days INTEGER NOT NULL,
  reopen_count INTEGER NOT NULL DEFAULT 0,
  reopened_at TEXT NOT NULL DEFAULT '',
  gross_before_reopen REAL,
  generated_at TEXT NOT NULL,
  finalized_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS run_lines (
  run_id TEXT NOT NULL,
  employee_id TEXT NOT NULL,
  name TEXT NOT NULL,
  emp_status TEXT NOT NULL DEFAULT '',
  ctc REAL NOT NULL DEFAULT 0,
  pf_eligible INTEGER NOT NULL DEFAULT 0,
  esic_eligible INTEGER NOT NULL DEFAULT 0,
  structure_code TEXT NOT NULL DEFAULT '',
  payable_days REAL NOT NULL,
  hold REAL NOT NULL DEFAULT 0,
  gross REAL NOT NULL DEFAULT 0,
  deductions REAL NOT NULL DEFAULT 0,
  net_pay REAL NOT NULL DEFAULT 0,
  net_payable REAL NOT NULL DEFAULT 0,
  employer_cost REAL NOT NULL DEFAULT 0,
  line_status TEXT NOT NULL DEFAULT 'Draft',
  warnings TEXT NOT NULL DEFAULT '',
  errors TEXT NOT NULL DEFAULT '',
  snapshot TEXT NOT NULL DEFAULT '{}',
  doj TEXT NOT NULL DEFAULT '',
  designation TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  pan TEXT NOT NULL DEFAULT '',
  uan TEXT NOT NULL DEFAULT '',
  esic_ip TEXT NOT NULL DEFAULT '',
  bank_name TEXT NOT NULL DEFAULT '',
  account_no TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (run_id, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_lines_run ON run_lines (run_id);

CREATE TABLE IF NOT EXISTS run_extras (
  run_id TEXT NOT NULL,
  employee_id TEXT NOT NULL,
  code TEXT NOT NULL,
  amount REAL NOT NULL,
  PRIMARY KEY (run_id, employee_id, code)
);

CREATE TABLE IF NOT EXISTS register (
  run_id TEXT NOT NULL,
  employee_id TEXT NOT NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  series TEXT NOT NULL,
  amount REAL NOT NULL,
  PRIMARY KEY (run_id, employee_id, code)
);

CREATE INDEX IF NOT EXISTS idx_register_emp ON register (employee_id, run_id);

CREATE TABLE IF NOT EXISTS jobs (
  job_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'payslip',
  status TEXT NOT NULL DEFAULT 'queued',
  token_hash TEXT NOT NULL,
  send_email INTEGER NOT NULL DEFAULT 0,
  limit_n INTEGER,
  test_override TEXT NOT NULL DEFAULT '',
  shards INTEGER NOT NULL DEFAULT 4,
  with_ytd INTEGER NOT NULL DEFAULT 0,
  dispatch_error TEXT NOT NULL DEFAULT '',
  token_expires_at TEXT NOT NULL DEFAULT '',
  finished_at TEXT NOT NULL DEFAULT '',
  folder_id TEXT NOT NULL DEFAULT '',
  worker_origin TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS job_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  employee_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'payslip',
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NOT NULL DEFAULT '',
  drive_file_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  pdf_done_at TEXT NOT NULL DEFAULT '',
  uploaded_at TEXT NOT NULL DEFAULT '',
  emailed_at TEXT NOT NULL DEFAULT '',
  deferred_until TEXT NOT NULL DEFAULT '',
  UNIQUE (run_id, employee_id, kind)
);

-- No (job_id, status) index. It added a row write on every insert and status change.
-- A few hundred items are a cheap scan against the 5 million row read budget.

CREATE TABLE IF NOT EXISTS job_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id TEXT NOT NULL,
  shard INTEGER NOT NULL DEFAULT -1,
  at TEXT NOT NULL,
  message TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS job_metrics (
  job_id TEXT NOT NULL,
  shard INTEGER NOT NULL,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (job_id, shard)
);

CREATE TABLE IF NOT EXISTS email_counter (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  test_sent INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO login_guard (id, fails, locked_until) VALUES (1, 0, '');
INSERT OR IGNORE INTO email_counter (id, test_sent) VALUES (1, 0);

CREATE TABLE IF NOT EXISTS pipeline_slots (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  inflight INTEGER NOT NULL DEFAULT 0,
  chain_failures INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO pipeline_slots (id, inflight) VALUES (1, 0);

CREATE TABLE IF NOT EXISTS email_daily (
  day TEXT PRIMARY KEY,
  sent INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO company (id, name, address, phone, email, pan, tan, gstin, pf_code, esic_code)
VALUES (
  1,
  'Dream Payroll Demo Pvt Ltd',
  '12 Example Lane, Demo Nagar, Raipur, Chhattisgarh 492001',
  '9000000000',
  'demo@example.com',
  'ABCDE1234F',
  'RAIP12345A',
  '',
  'PFDEMO0000',
  'ESICDEMO0000'
);

INSERT OR IGNORE INTO settings (key, value) VALUES
  ('EMP_ID_PREFIX', 'DRM'),
  ('EMP_ID_PAD_WIDTH', '3'),
  ('EMP_ID_LAST_NUMBER', '0'),
  ('SESSION_TIMEOUT_MINUTES', '60'),
  ('PAY_DEFAULT_STRUCTURE', 'STD'),
  ('FY_START_MONTH', '4'),
  ('EMAIL_MODE', 'test'),
  ('TEST_EMAIL_CAP', '100'),
  ('EMAIL_DAILY_LIMIT', '500'),
  ('PAYSLIP_FOLDER_NAME', 'Payslips'),
  ('SCHEMA_VERSION', '1');

INSERT OR IGNORE INTO statutory (key, value) VALUES
  ('CTC_INCLUDES_EMPLOYER_CONTRIB', 'Yes'),
  ('ROUND_DECIMALS', '0'),
  ('PF_APPLICABLE', 'Yes'),
  ('ESIC_APPLICABLE', 'Yes'),
  ('PT_APPLICABLE', 'No'),
  ('PF_BASE_CODE', 'E1'),
  ('PF_EMPLOYEE_RATE', '12'),
  ('PF_EMPLOYER_RATE', '12'),
  ('PF_BASIC_CEILING', '15000'),
  ('PF_CEILING_PRORATE', 'No'),
  ('PF_EMPLOYEE_CODE', 'D1'),
  ('PF_EMPLOYER_CODE', 'C1'),
  ('ESIC_EMPLOYEE_RATE', '0.75'),
  ('ESIC_EMPLOYER_RATE', '3.25'),
  ('ESIC_GROSS_LIMIT', '21000'),
  ('ESIC_EMPLOYEE_CODE', 'D2'),
  ('ESIC_EMPLOYER_CODE', 'C2'),
  ('PT_CODE', 'D3'),
  ('PT_BASE', 'GROSS'),
  ('EPS_EMPLOYER_RATE', '8.33');

INSERT OR IGNORE INTO pay_heads (code, series, head_type, name, description, on_payslip, active, sort_order) VALUES
  ('E1', 'E', 'Fixed', 'Basic Salary', 'Core salary, base for HRA and PF', 1, 1, 1),
  ('E2', 'E', 'Fixed', 'House Rent Allowance', 'HRA', 1, 1, 2),
  ('E3', 'E', 'Fixed', 'Performance Linked Incentive', 'Balancing earning', 1, 1, 3),
  ('D1', 'D', 'Fixed', 'PF Employee Share', 'Provident Fund — employee', 1, 1, 4),
  ('D2', 'D', 'Fixed', 'ESIC Employee Share', 'ESIC — employee', 1, 1, 5),
  ('D3', 'D', 'Fixed', 'Professional Tax', 'State professional tax', 1, 1, 6),
  ('C1', 'C', 'Fixed', 'PF Employer Share', 'Provident Fund — employer, not on the slip', 0, 1, 7),
  ('C2', 'C', 'Fixed', 'ESIC Employer Share', 'ESIC — employer, not on the slip', 0, 1, 8);

INSERT OR IGNORE INTO structures (code, name, description, active, is_default) VALUES
  ('STD', 'Standard', 'Basic 50% of Gross, HRA 40% of Basic, PLI balance', 1, 1);

INSERT OR IGNORE INTO structure_rows (structure_code, code, basis, value, notes, sort_order) VALUES
  ('STD', 'E1', 'PCT_OF_GROSS', '50', 'Base for PF and HRA', 1),
  ('STD', 'E2', 'PCT_OF_BASIC', '40', '', 2),
  ('STD', 'E3', 'BALANCE', '', 'Absorbs the remainder', 3);

INSERT OR IGNORE INTO masters (kind, name, attribute, active) VALUES
  ('DEPARTMENT', 'Management', '', 1),
  ('DEPARTMENT', 'Accounts & Finance', '', 1),
  ('DEPARTMENT', 'Sales & Marketing', '', 1),
  ('DEPARTMENT', 'Operations', '', 1),
  ('DEPARTMENT', 'Production', '', 1),
  ('DEPARTMENT', 'Stores & Purchase', '', 1),
  ('DEPARTMENT', 'HR & Admin', '', 1),
  ('DEPARTMENT', 'IT', '', 1),
  ('DEPARTMENT', 'Logistics', '', 1),
  ('DEPARTMENT', 'Quality', '', 1),
  ('DEPARTMENT', 'Maintenance', '', 1),
  ('DEPARTMENT', 'Security', '', 1),
  ('DEPARTMENT', 'Housekeeping', '', 1),
  ('DESIGNATION', 'Director', '', 1),
  ('DESIGNATION', 'General Manager', '', 1),
  ('DESIGNATION', 'Manager', '', 1),
  ('DESIGNATION', 'Assistant Manager', '', 1),
  ('DESIGNATION', 'Senior Executive', '', 1),
  ('DESIGNATION', 'Executive', '', 1),
  ('DESIGNATION', 'Junior Executive', '', 1),
  ('DESIGNATION', 'Supervisor', '', 1),
  ('DESIGNATION', 'Officer', '', 1),
  ('DESIGNATION', 'Assistant', '', 1),
  ('DESIGNATION', 'Technician', '', 1),
  ('DESIGNATION', 'Operator', '', 1),
  ('DESIGNATION', 'Driver', '', 1),
  ('DESIGNATION', 'Office Assistant', '', 1),
  ('DESIGNATION', 'Security Guard', '', 1),
  ('DESIGNATION', 'Housekeeping Staff', '', 1),
  ('DESIGNATION', 'Trainee', '', 1),
  ('DESIGNATION', 'Intern', '', 1),
  ('WORK_LOCATION', 'Head Office', '', 1),
  ('WORK_LOCATION', 'Branch Office', '', 1),
  ('WORK_LOCATION', 'Plant', '', 1),
  ('WORK_LOCATION', 'Site', '', 1),
  ('WORK_LOCATION', 'Warehouse', '', 1),
  ('WORK_LOCATION', 'Depot', '', 1),
  ('EMP_STATUS', 'Probation', 'ACTIVE', 1),
  ('EMP_STATUS', 'Confirmed', 'ACTIVE', 1),
  ('EMP_STATUS', 'Notice Period', 'ACTIVE', 1),
  ('EMP_STATUS', 'Resigned', 'EXITED', 1),
  ('EMP_STATUS', 'Terminated', 'EXITED', 1),
  ('EMP_STATUS', 'Retired', 'EXITED', 1),
  ('EMP_STATUS', 'Absconding', 'EXITED', 1),
  ('EMP_STATUS', 'Deceased', 'EXITED', 1),
  ('LEAVE_SCHEME', '1', '', 1),
  ('LEAVE_SCHEME', '2', '', 1),
  ('LEAVE_SCHEME', '3', '', 1),
  ('LEAVE_SCHEME', '4', '', 1),
  ('LEAVE_SCHEME', '5', '', 1),
  ('LEAVE_SCHEME', '6', '', 1),
  ('LEAVE_SCHEME', '7', '', 1),
  ('LEAVE_SCHEME', '8', '', 1),
  ('LEAVE_SCHEME', '9', '', 1),
  ('GENDER', 'Male', '', 1),
  ('GENDER', 'Female', '', 1),
  ('GENDER', 'Other', '', 1),
  ('YES_NO', 'Yes', '', 1),
  ('YES_NO', 'No', '', 1);
