// Keep the menu-only and --survey commands on the current engine and cache.
process.argv.push('--offers');
await import('./rate-pool.mjs');
