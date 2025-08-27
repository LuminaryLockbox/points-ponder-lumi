# Project Context for Claude

## Useful Documentation Links

### Supabase Documentation
- Context7 Supabase Docs: https://context7.com/supabase/supabase
  Use this for up-to-date Supabase documentation and examples.

## Project Information

This project uses:
- Ponder for blockchain indexing

## Important Notes

### Database Column Naming
- Ponder uses camelCase in code (e.g., `transferInTimestamp`)
- PostgreSQL/Supabase uses snake_case (e.g., `transfer_in_timestamp`)
- When using a Supabase client directly, always use snake_case for column names