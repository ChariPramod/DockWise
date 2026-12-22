# Security

Please report a weakness privately: open the repository's **Security** tab and
choose **Report a vulnerability**. Don't open a public issue for it. You can
expect a first answer within a week.

Only the `main` branch is supported. `legacy/` is an earlier version of the app,
kept for comparison. It is not maintained and should not be deployed.

## Before you put DockWise on the internet

The API is built to run on your own machine. It has no accounts, no rate limit
and no spending cap. If you set `DOCKWISE_LLM_PROVIDER` on a public server,
anyone can spend your model budget. Add a rate limit and a cap first.
