/**
 * Synthetic employees only. Names, PANs, Aadhaar and bank details are invented.
 * Nothing here is a real person.
 */

const FIRST = [
  'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan', 'Krishna', 'Ishaan',
  'Ananya', 'Diya', 'Myra', 'Aadhya', 'Anika', 'Navya', 'Sara', 'Kiara', 'Priya', 'Kavya',
  'Rohan', 'Kabir', 'Dev', 'Neil', 'Yash', 'Aryan', 'Kunal', 'Harsh', 'Omkar', 'Tarun',
  'Meera', 'Nisha', 'Pooja', 'Ritika', 'Sneha', 'Tanvi', 'Isha', 'Lavanya', 'Bhavna', 'Chitra',
];
const LAST = [
  'Sharma', 'Verma', 'Iyer', 'Nair', 'Reddy', 'Patel', 'Joshi', 'Kapoor', 'Das', 'Rao',
  'Mehta', 'Chopra', 'Gill', 'Bose', 'Kulkarni', 'Deshmukh', 'Shetty', 'Pillai', 'Banerjee', 'Naidu',
];

const DEPARTMENTS = ['Management', 'Accounts & Finance', 'Sales & Marketing', 'Operations', 'Production', 'Stores & Purchase', 'HR & Admin', 'IT', 'Logistics', 'Quality'];
const DESIGNATIONS = ['Manager', 'Assistant Manager', 'Senior Executive', 'Executive', 'Officer', 'Assistant', 'Technician', 'Trainee'];
const LOCATIONS = ['Head Office', 'Branch Office', 'Plant', 'Site', 'Warehouse', 'Depot'];
const BANKS = ['State Bank of India', 'Bank of Baroda', 'HDFC Bank', 'ICICI Bank', 'Axis Bank'];
const CTCS = [11500, 13000, 14000, 15000, 16000, 17000, 18000, 19000, 20000, 22000, 24000, 28000, 30000, 35000, 40000, 60000, 90000];

function pan(n) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const digits = String(n % 10000).padStart(4, '0');
  let x = Math.floor(n / 10000);
  let chars = '';
  for (let i = 0; i < 5; i++) {
    chars += A[x % 26];
    x = Math.floor(x / 26);
  }
  return chars + digits + A[n % 26];
}

function padId(n, prefix, width) {
  return prefix + '-' + String(n).padStart(width, '0');
}

/**
 * Build one fake employee. `n` is 1-based sequence.
 * Joining date defaults to 2024-04-01 so a 2026 month includes them.
 */
export function buildSyntheticEmployee(n, opts = {}) {
  const prefix = opts.prefix || 'DRM';
  const width = opts.pad || 3;
  const first = FIRST[(n - 1) % FIRST.length];
  const last = LAST[Math.floor((n - 1) / FIRST.length) % LAST.length];
  const disambiguator = n > FIRST.length * LAST.length ? ' ' + n : '';
  const ctc = CTCS[(n - 1) % CTCS.length];
  const doj = opts.dateOfJoining || '2024-04-01';
  const year = 1975 + (n % 25);
  const dobMonth = String((n % 12) + 1).padStart(2, '0');
  const dobDay = String((n % 27) + 1).padStart(2, '0');
  const exited = opts.forceExited || (opts.mixStatuses && n % 47 === 0);
  return {
    employeeId: padId(n, prefix, width),
    name: first + ' ' + last + disambiguator,
    designation: DESIGNATIONS[(n - 1) % DESIGNATIONS.length],
    department: (opts.departments || DEPARTMENTS)[(n - 1) % (opts.departments || DEPARTMENTS).length],
    workLocation: LOCATIONS[(n - 1) % LOCATIONS.length],
    leaveScheme: String((n % 9) + 1),
    empStatus: exited ? 'Resigned' : 'Confirmed',
    dateOfJoining: doj,
    dateOfBirth: year + '-' + dobMonth + '-' + dobDay,
    dateOfLeaving: exited ? '2024-01-15' : '',
    reasonForLeaving: exited ? 'Synthetic exit' : '',
    mobile: '9' + String(100000000 + (n % 900000000)).slice(-9),
    email: 'emp' + n + '@example.com',
    pan: pan(n),
    aadhaar: ('0000' + String(10000000 + n).slice(-8)).slice(0, 12),
    gender: n % 2 === 0 ? 'Female' : 'Male',
    ctc,
    pfEligible: ctc < 50000,
    esicEligible: ctc <= 22000,
    structureCode: opts.structureCode || 'STD',
    uan: String(100000000000 + n),
    esicIp: ctc <= 22000 ? String(2000000000 + n) : '',
    bankName: BANKS[(n - 1) % BANKS.length],
    accountNo: String(100000000000 + n * 17),
    ifsc: 'SBIN0001234',
    reportingManager: '',
  };
}

export function buildSyntheticEmployees(count, opts = {}) {
  const start = opts.start || 1;
  const out = [];
  for (let i = 0; i < count; i++) out.push(buildSyntheticEmployee(start + i, opts));
  return out;
}

export const SYNTHETIC_LISTS = { FIRST, LAST, DEPARTMENTS, DESIGNATIONS, LOCATIONS };
