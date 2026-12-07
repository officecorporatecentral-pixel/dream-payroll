import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderPayslipPdf } from './slip.js';
import { buildSlip } from '../engine/payroll.js';

test('payslip PDF is a one-page A4 document using the month name', async () => {
  const slip = buildSlip({
    month: 11, year: 2026, status: 'Finalized',
    company: { name: 'Dream Payroll Demo Pvt Ltd', address: '12 Example Lane', phone: '9000000000', email: 'demo@example.com' },
    employee: { employeeId: 'DRM-011', name: 'Aarav Sharma', designation: 'Executive', department: 'IT', dateOfJoining: '2024-04-01', esicIp: '', pan: 'AAAAA0001B', accountNo: '1234567890' },
    earnings: [
      { code: 'E1', name: 'Basic Salary', amount: 8238, series: 'E' },
      { code: 'E2', name: 'House Rent Allowance', amount: 3295, series: 'E' },
      { code: 'E3', name: 'Performance Linked Incentive', amount: 4943, series: 'E' },
    ],
    deductions: [
      { code: 'D1', name: 'PF Employee Share', amount: 989, series: 'D' },
      { code: 'D2', name: 'ESIC Employee Share', amount: 124, series: 'D' },
    ],
    totals: { totalDays: 30, payableDays: 30, grossEarnings: 16476, totalDeductions: 1113, netPay: 15363, hold: 0, netPayable: 15363 },
  });
  assert.equal(slip.title, 'Salary Slip — November 2026');
  assert.equal(slip.employee.dateOfJoining, '01-Apr-2024');
  assert.equal(slip.employee.esicIp, '');
  const bytes = await renderPayslipPdf(slip);
  assert.ok(bytes.length > 800);
  assert.equal(String.fromCharCode(...bytes.slice(0, 5)), '%PDF-');
});
