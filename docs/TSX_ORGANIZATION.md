# TSX organization

- Audited 33 files under `src/**/*.tsx` by line count; none exceed 300 lines.
- Largest file: `src/app/admin/verify.tsx` (179 lines).
- Multiple exported UI components: 1 file, `src/app/identity/token-form.tsx` (2 components).
- Identical top-level helpers duplicated across TSX files: 0.
- Unused TSX import removed: React namespace import from `src/app/forgot-password/recovery-notice.tsx`.
- The old password input wrapper was replaced by `src/app/identity/password-field.tsx`.

## Split later

- `src/app/identity/token-form.tsx`: consider splitting verification and reset forms when either flow grows.

No broad TSX refactor was made.
