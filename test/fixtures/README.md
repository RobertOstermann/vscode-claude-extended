# Fixtures

Sample `cswap list --json` output for checking the schema by hand
(`npm run check:fixtures`).

- `list-ok.json` is real output, with emails and organization ids replaced.
- `synthetic-*.json` are written by hand from the cswap source, for cases that
  are hard to reproduce on demand (a 429 with last-good data, no accounts, an
  error envelope). Replace them with real output when one is captured.
