# Lead rotation and work history

Administrators can open **Lead rotation** in the sidebar to filter the sales directory to RNR leads, or use the rotation panel in **All leads**. Select individual records or choose **Select RNR on this page**; selections can span pages (maximum 500 per batch).

The sales panel provides three methods:

- **Selected rotation:** distribute selected RNR leads across eligible employees, balancing assignments in the batch and then active lead counts.
- **Random rotation:** assign each selected RNR lead to a randomly chosen eligible employee. This randomizes recipients, not the selection of leads.
- **Selective rotation:** choose one sales employee to receive the selected RNR leads.

Only `RINGING NOT RESPONDING` records can rotate through the sales panel. The current owner is always excluded. Other statuses (including Cold), archived/missing records, stale versions and records without an eligible recipient are skipped with a reason. Selective rotation skips records already owned by the chosen employee. Recipients must have the `agent` role. Successful records are removed from the selection; skipped records stay selected for review. Status, comments, remarks, follow-ups and recorded work are preserved.

For a single RNR lead, open **Administrator actions -> Rotate RNR lead**. Save any draft first. This uses the same balanced sales rotation.

The older `crm_rotate_leads` RPC remains available for existing integrations that rotate RNR and Cold leads. The sales interface uses the separate RNR-only `crm_rotate_sales_leads` RPC.

Admins can open **Comments → Ownership & work history** to see assignment changes, the administrator who reassigned each lead, and work attributed to each person. Work comes from calls, emails, notes, completed visits and audited lead edits/comments. Assignment is listed separately and does not count as work. Existing audit/activity records remain visible. Assignment tracking starts with the owner present when this migration is applied; earlier ownership changes are not reconstructed.

## Database setup

Apply [crm_lead_rotation.sql](crm_lead_rotation.sql) to Supabase after the CRM operations, member profiles, realtime status, lead workspace and admin-only transfer migrations. It creates an admin-readable assignment journal, captures all new owner changes, adds the admin-only rotation RPC, accepts the Cold status, and includes the journal in encrypted exports. Applying it again does not duplicate the starting assignments.

Then apply [crm_sales_lead_rotation.sql](crm_sales_lead_rotation.sql) to enable the three RNR-only sales methods. It can be applied repeatedly and shares the legacy rotation lock. Apply this migration before deploying the updated sales interface.

The local development backend supports both rotation RPCs and persists assignments and work audits in the ignored `.local-dev/crm.json`. It requires another employee profile to rotate to. The existing single-admin local login does not create additional employee accounts, and rotation does not create them automatically.

## Verification

- `npx tsc --noEmit`
- `node --test tests/lead-rotation-local.test.mjs` — isolated temporary local database; does not touch workspace data or credentials.
- `psql -X -v ON_ERROR_STOP=1 -f tests/lead-rotation.sql <connection options>` — only against an empty disposable PostgreSQL database. Covers admin permissions, current-owner exclusion, batch distribution, stale versions, status/notes preservation, missing recipients, Cold status and assignment journal protection.
- `psql -X -v ON_ERROR_STOP=1 -f tests/sales-lead-rotation.sql <connection options>` -- only against an empty disposable PostgreSQL database. Includes the legacy checks plus all three sales methods, RNR-only eligibility, recipient validation, history, idempotency and admin permissions.
- `npm run build`
