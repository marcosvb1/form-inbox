import { defineEveryApp } from "@every-app/sdk";

export default defineEveryApp({
  id: "form-inbox",
  name: "Form Inbox",
  description:
    "Gives any website's forms an endpoint that stores, emails and exports what people send.",
  icon: "/icon.svg",
  access: "everyone",
  resources: {
    // Forms, submissions and file records.
    d1: ["DB"],
    // Files attached to submissions.
    r2: ["files"],
  },
  // Web forms on other sites post here, and the thank-you page they land on
  // is open to the same visitors. Everything else needs a signed-in member.
  public: [
    { path: "/f/:id", methods: ["POST", "OPTIONS"] },
    { path: "/f/:id/thanks", methods: ["GET"] },
  ],
  // The stylesheet the thank-you page loads.
  publicAssets: ["/assets/**"],
  capabilities: {
    email: {
      access: "write",
      why: "Emails each submission to the form's recipients and sends the optional autoresponse.",
    },
  },
  features: {
    email: {
      name: "Email notifications",
      why: "Emails each submission to the form's recipients and sends the optional autoresponse. Without it, submissions are only kept in the inbox.",
      capabilities: ["email"],
    },
  },
});
