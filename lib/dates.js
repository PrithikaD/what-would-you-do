export const longDate = (day, opts = { month: 'long', day: 'numeric', year: 'numeric' }) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('en-US', opts);
