# CaterWise — Frontend MVP (static prototype)

Static HTML prototypes for the three core MVP screens. These are standalone and do **not** depend on or modify `client/` or `server/`.

| Step | Page | File |
|------|------|------|
| 1 | Event Constraints (intake form + live sanity check) | [`event-parameters-intake/EventParametersIntake.html`](event-parameters-intake/EventParametersIntake.html) |
| 2 | Compare Trade-offs (AI fork in the road + vendor list) | [`vendor-comparison/VendorComparison.html`](vendor-comparison/VendorComparison.html) |
| 3 | Vendor Action Plan (finalized order drawer) | [`vendor-action-plan/VendorActionPlan.html`](vendor-action-plan/VendorActionPlan.html) |

## Running locally

No build step. Open any file directly in a browser, or serve the folder:

```bash
cd frontend-mvp
python3 -m http.server 8080
# then visit http://localhost:8080/event-parameters-intake/EventParametersIntake.html
```

Styling uses the Tailwind Play CDN with the CaterWise design tokens inlined in each page. All data is currently hard-coded mock data; wiring to the Django API in `server/` is a follow-up.
