# Rules from Elia (the owner) for every project in this repo

## Language
- Progress notes and steps while working may be in English.
- **The final message of every task is in Hebrew**, short and simple (Elia does not read English well), with a "how to test on the phone" part and an honest "not verified" part.

## Release flow: demo first, then the real app
- Every change is pushed first to the `staging` branch. Vercel builds preview (demo) deployments from it, separate from the live apps.
- Run the project's tests and confirm the preview deployment is READY and loads.
- Only when everything passes, fast-forward `main` to the same commit (that is what goes live). If something fails on the demo, fix it on `staging`; `main` is not touched.
- Database changes: test on a local copy first and keep them compatible with the live app before applying.
- No pull requests unless Elia asks. Never ask Elia to paste tokens or secrets.
