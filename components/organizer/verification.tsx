"use client";

import { useState, type FormEvent } from "react";

import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Select,
  Textarea,
} from "@/components/ui";
import { api, errorMessage, fieldErrors, type Schemas } from "@/lib/api/client";
import { BUSINESS_TYPES, VERIFICATION_LABELS } from "@/lib/verification";

type Verification = Schemas["OrganizerVerification"];

const NEXT_STEP: Record<Verification["status"], string> = {
  pending: "Trybe is checking your details. You'll get a notification here.",
  approved:
    "Trybe checked your business. You're ready for paid events when they launch.",
  declined: "Fix what's below and send your details again.",
};

// OrganizerVerification sends business details to Trybe and shows the decision.
export function OrganizerVerification({
  initial,
}: {
  // undefined when it could not be loaded; null when nothing was sent yet.
  initial?: Verification | null;
}) {
  const [current, setCurrent] = useState(initial);
  const [editing, setEditing] = useState(
    initial === null || initial?.status === "declined",
  );
  if (current === undefined)
    return (
      <Alert>
        Your verification could not be loaded. Reload the page to try again.
      </Alert>
    );
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex-1 text-base font-semibold">
          Business verification
        </h2>
        {current && (
          <Badge tone={current.status === "declined" ? "danger" : "neutral"}>
            {VERIFICATION_LABELS[current.status]}
          </Badge>
        )}
      </div>
      <p className="mt-1 text-sm text-muted">
        {current
          ? NEXT_STEP[current.status]
          : "Needed for paid events only. Free events never need it."}
      </p>
      {current?.decline_reason && (
        <div className="mt-4">
          <Alert>
            <span className="break-words whitespace-pre-wrap">
              {current.decline_reason}
            </span>
          </Alert>
        </div>
      )}
      {editing ? (
        <DetailsForm
          current={current}
          onCancel={
            current && current.status !== "declined"
              ? () => setEditing(false)
              : undefined
          }
          onSent={(sent) => {
            setCurrent(sent);
            setEditing(false);
          }}
        />
      ) : (
        current && (
          <>
            <VerificationDetails details={current} />
            <Button
              variant="secondary"
              className="mt-4"
              onClick={() => setEditing(true)}
            >
              Change details
            </Button>
          </>
        )
      )}
    </Card>
  );
}

// VerificationDetails lists what was sent, for the organizer and for administrators.
export function VerificationDetails({ details }: { details: Verification }) {
  const rows = [
    ["Type", BUSINESS_TYPES[details.business_type]],
    ["Legal name", details.legal_name],
    ["Registration number", details.registration_number],
    ["Address", details.address],
  ];
  return (
    <dl className="mt-4 space-y-3 break-words">
      {rows.map(
        ([label, value]) =>
          value && (
            <div key={label}>
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="whitespace-pre-wrap">{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

function DetailsForm({
  current,
  onCancel,
  onSent,
}: {
  current: Verification | null;
  onCancel?: () => void;
  onSent: (sent: Verification | null) => void;
}) {
  const [form, setForm] = useState({
    business_type: current?.business_type ?? ("registered" as const),
    legal_name: current?.legal_name ?? "",
    registration_number: current?.registration_number ?? "",
    address: current?.address ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [pending, setPending] = useState(false);
  const registered = form.business_type === "registered";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setErrors({});
    setFailure("");
    setPending(true);
    const result = await api
      .POST("/organizer/verification", { body: form })
      .catch(() => undefined);
    setPending(false);
    if (result?.data) return onSent(result.data.verification);
    setErrors(fieldErrors(result?.error));
    setFailure(
      errorMessage(result?.error, "Your details weren't sent. Try again."),
    );
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
      {current?.status === "approved" && (
        <p className="text-sm font-medium">
          New details need a new check. You won&apos;t be verified until Trybe
          approves them.
        </p>
      )}
      <Field label="Type" error={errors.business_type}>
        {(control) => (
          <Select
            {...control}
            value={form.business_type}
            disabled={pending}
            onChange={(event) =>
              setForm({
                ...form,
                business_type: event.target
                  .value as Verification["business_type"],
              })
            }
          >
            {Object.entries(BUSINESS_TYPES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field
        label={registered ? "Registered business name" : "Your full legal name"}
        error={errors.legal_name}
      >
        {(control) => (
          <Input
            {...control}
            value={form.legal_name}
            maxLength={200}
            disabled={pending}
            onChange={(event) =>
              setForm({ ...form, legal_name: event.target.value })
            }
          />
        )}
      </Field>
      {registered && (
        <Field
          label="Registration number"
          hint="In Nigeria, your CAC number."
          error={errors.registration_number}
        >
          {(control) => (
            <Input
              {...control}
              value={form.registration_number}
              maxLength={60}
              disabled={pending}
              onChange={(event) =>
                setForm({ ...form, registration_number: event.target.value })
              }
            />
          )}
        </Field>
      )}
      <Field
        label="Address"
        hint="Only Trybe's admins see it."
        error={errors.address}
      >
        {(control) => (
          <Textarea
            {...control}
            value={form.address}
            maxLength={400}
            disabled={pending}
            onChange={(event) =>
              setForm({ ...form, address: event.target.value })
            }
          />
        )}
      </Field>
      {failure && <Alert>{failure}</Alert>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={pending}>
          Send for verification
        </Button>
        {onCancel && (
          <Button variant="secondary" disabled={pending} onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
