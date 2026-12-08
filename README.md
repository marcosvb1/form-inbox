# Form Inbox

Form Inbox gives the forms on your websites an endpoint to post to. It keeps every submission in a searchable inbox, emails it to the people you choose, and lets you export it.

Inspired by https://formspree.io

Built with [oss.new](https://oss.new) for [EveryApp](https://github.com/every-app/every-app).

## Features

- Create forms, each with a random public endpoint, notification addresses, an optional allowed domain, redirect URL and on/off switch.
- Post to the endpoint from any site as HTML, multipart or JSON, with CORS, a honeypot field and validation errors.
- Attach up to 5 files of 25 MB each, downloadable only by the form's owner or an admin.
- Browse, search, open, mark as spam and delete submissions, and export them as CSV or JSON.
- Get each submission by email with Reply-To set to the sender, and send an optional autoresponse.
- Read a form's submissions as JSON from a script using a Gateway personal access token.

Left out: accounts and sign-in, which your Gateway handles; integrations and webhooks; rules and email routing; custom email templates and sending domains; CAPTCHA and automatic spam filtering; plans and quotas; projects, guides and analytics reports.

## Setup

```sh
pnpm install
pnpm dev            # run locally behind a development Gateway
pnpm test           # unit tests
pnpm run deploy     # deploy to your Gateway
```

The release needs R2 turned on in the Cloudflare account. There are no secrets or settings. Email is an optional feature: an admin sets up the Gateway's sender (`everyapp configure form-inbox`) to turn on notifications and autoresponses. Without it, submissions are still stored and each form shows that notifications are off.

Members open the app at its own address behind your Gateway. Each member sees their own forms; organization admins see every form. The endpoint `/f/<id>` and its thank-you page are public. The API is `GET /api/forms/<id>/submissions?limit=50&offset=0` with a personal access token.

The checks in `checks/` run against a packaged release. Real email delivery and a live deployment were not exercised by them.

## Limitations

- Spam is only caught by the honeypot field, the allowed domain and manual marking.
- Mail sending is subject to the Gateway's daily email budget.
- Exports and the API return field values as text.
