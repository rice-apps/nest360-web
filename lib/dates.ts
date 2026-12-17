// "March 2026": how cards and pages show when something was posted or updated
export function formatMonthYear(date: string) {
  return new Date(date).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}
