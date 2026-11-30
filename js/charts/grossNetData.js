// The summary is in millions of CAD; the workbook detail is in signed dollars.
function numeric(value, name) {
  if (value == null || String(value).trim() === '' || !Number.isFinite(Number(value))) {
    throw new Error('Missing or invalid amount for ' + name);
  }
  return Number(value);
}

export function budgetServices(rows) {
  const names = new Set();
  const services = rows.map(row => {
    const service = row.service;
    if (!service || names.has(service)) throw new Error('Missing or duplicate budget service');
    names.add(service);
    const gross = numeric(row.gross_millions, service);
    const net = numeric(row.net_millions, service);
    const revenue = numeric(row.revenue_millions, service);
    if (Math.abs(gross - revenue - net) > .002) throw new Error('Unreconciled operating budget for ' + service);
    return { service, gross, revenue, net };
  });
  if (!services.length) throw new Error('No service budgets found');
  for (const measure of ['gross', 'net']) {
    const sorted = [...services].sort((a, b) => b[measure] - a[measure] || a.service.localeCompare(b.service));
    sorted.forEach((row, i) => { row[measure + 'Rank'] = i + 1; });
  }
  return services;
}

export function revenueSources(rows, services) {
  const entries = rows.filter(row => row.type === 'Revenues').map(row => ({
    service: row.service, category: row.category, item: row.item,
    cents: -Math.round(numeric(row.signed_cad, row.service) * 100),
  }));
  const byService = d3.group(entries, row => row.service);
  const result = new Map();
  const sum = lines => d3.sum(lines, line => line.cents);
  const byAmount = (a, b) => b.cents - a.cents || a.name.localeCompare(b.name);
  for (const { service, revenue } of services) {
    const lines = byService.get(service) || [];
    if (sum(lines) !== Math.round(revenue * 1e8)) throw new Error('Unreconciled revenue for ' + service);
    const categories = d3.groups(lines, row => row.category).map(([name, records]) => ({
      name, cents: sum(records),
      items: d3.rollups(records, sum, row => row.item)
        .map(([name, cents]) => ({ name, cents })).sort(byAmount),
    })).sort(byAmount);
    result.set(service, categories);
  }
  return result;
}
