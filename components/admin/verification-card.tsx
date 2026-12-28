"use client";

import { ReasonAction } from "@/components/admin/reason-action";
import { VerificationDetails } from "@/components/organizer/verification";
import { Badge, Card } from "@/components/ui";
import { api, type Schemas } from "@/lib/api/client";
import { VERIFICATION_LABELS } from "@/lib/verification";

type Verification = Schemas["AdminVerification"];

// VerificationCard shows the business details an organizer sent and the decisions that fit.
export function VerificationCard({
  verification: v,
}: {
  verification: Verification;
}) {
  const send =
    (action: "verify" | "decline_verification" | "withdraw_verification") =>
    (reason: string) =>
      api.POST("/admin/verifications/{verificationId}/actions", {
        params: { path: { verificationId: v.id } },
        body: { action, reason },
      });
  return (
    <Card aria-labelledby="verification-heading">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="verification-heading" className="flex-1 text-lg font-bold">
          Business verification
        </h2>
        <Badge tone={v.status === "declined" ? "danger" : "neutral"}>
          {VERIFICATION_LABELS[v.status]}
        </Badge>
      </div>
      <VerificationDetails details={v} />
      <dl className="mt-3 space-y-3 break-words">
        <div>
          <dt className="text-sm text-muted">Based in</dt>
          <dd>{[v.city, v.country_code].filter(Boolean).join(", ")}</dd>
        </div>
        {v.website && (
          <div>
            <dt className="text-sm text-muted">Website</dt>
            <dd>
              <a
                className="underline"
                href={v.website}
                target="_blank"
                rel="noopener noreferrer nofollow"
              >
                {v.website}
              </a>
            </dd>
          </div>
        )}
      </dl>
      {v.status !== "declined" && (
        <div className="mt-4 flex flex-wrap gap-3">
          {v.status === "pending" ? (
            <>
              <ReasonAction
                label="Approve"
                title={`Approve ${v.legal_name}?`}
                description="They can run paid events once those launch. New details would need a new check."
                hint="What you checked. Only admins see it."
                send={send("verify")}
              />
              <ReasonAction
                label="Decline"
                title={`Decline ${v.legal_name}?`}
                description="They can fix their details and send them again. Free events aren't affected."
                hint="The organizer sees this."
                danger
                send={send("decline_verification")}
              />
            </>
          ) : (
            <ReasonAction
              label="Withdraw approval"
              title={`Withdraw approval for ${v.legal_name}?`}
              description="They stop being verified now, and can send new details. Free events aren't affected."
              hint="The organizer sees this."
              danger
              send={send("withdraw_verification")}
            />
          )}
        </div>
      )}
    </Card>
  );
}
